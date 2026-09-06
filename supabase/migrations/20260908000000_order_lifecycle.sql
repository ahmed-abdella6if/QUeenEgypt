-- =============================================================
-- Queen Egypt — Order lifecycle, stock restoration, cancellation, history
-- =============================================================
-- New file only — does not edit any already-applied migration.
-- `orders` had exactly one row at the time of writing this (status
-- 'shipped', no 'pending_payment' rows — confirmed live before applying),
-- so retiring 'pending_payment' in favor of 'pending' is safe.
--
-- Lifecycle: pending -> confirmed -> processing -> shipped -> delivered,
-- with `cancelled` reachable from any non-terminal state. `delivered` and
-- `cancelled` are terminal — nothing transitions out of either. This is
-- enforced with an explicit transition table in admin_update_order_status()
-- (not just "is p_status one of the six values", which is all the
-- previous version checked) and mirrored in cancel_own_order()'s narrower
-- customer-facing rule (pending/confirmed only).
-- =============================================================

-- ---------------------------------------------------------------
-- status — six-state lifecycle, "pending" replaces "pending_payment".
-- Orders now start "pending" (awaiting admin confirmation) rather than
-- jumping straight to "confirmed" — COD has no payment gate, but a review
-- step before committing to fulfillment is still useful.
-- ---------------------------------------------------------------
alter table orders drop constraint if exists orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'));
alter table orders alter column status set default 'pending';

-- =================================================================
-- order_status_history — real audit trail, one row per legitimate
-- transition (never backfilled/faked).
-- =================================================================
create table if not exists order_status_history (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders (id) on delete cascade,
  status     text not null,
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_history_order_id on order_status_history (order_id);

alter table order_status_history enable row level security;

drop policy if exists "Users can read own order history" on order_status_history;
create policy "Users can read own order history"
  on order_status_history for select
  using (exists (select 1 from orders where orders.id = order_status_history.order_id and orders.user_id = auth.uid()));

drop policy if exists "Admins can read all order history" on order_status_history;
create policy "Admins can read all order history"
  on order_status_history for select using (is_admin());

-- No insert/update/delete policy for anyone — only written by the
-- security-definer functions below.

-- =================================================================
-- restore_order_stock() — internal helper, not exposed to any role.
-- Called only from within admin_update_order_status()/cancel_own_order(),
-- both of which already row-lock the order and validate the transition
-- before calling this, so it never runs twice for the same cancellation.
-- =================================================================
create or replace function restore_order_stock(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
begin
  for v_item in select product_id, quantity from order_items where order_id = p_order_id and product_id is not null
  loop
    update products set stock = stock + v_item.quantity where id = v_item.product_id;
  end loop;
end;
$$;

revoke execute on function restore_order_stock(uuid) from public;
revoke execute on function restore_order_stock(uuid) from authenticated;

-- =================================================================
-- create_order() — same signature (p_items, p_customer, p_lang), so this
-- is a clean REPLACE. Orders now start "pending" instead of "confirmed",
-- and the initial history row + notification are written here.
-- =================================================================
create or replace function create_order(p_items jsonb, p_customer jsonb, p_lang text default 'en')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id        uuid := auth.uid();
  v_user_email     text := auth.jwt() ->> 'email';
  v_lang           text := case when p_lang in ('en', 'ar') then p_lang else 'en' end;
  v_item           jsonb;
  v_product        products%rowtype;
  v_quantity       integer;
  v_unit_price     numeric(10, 2);
  v_line_subtotal  numeric(10, 2);
  v_subtotal       numeric(10, 2) := 0;
  v_shipping_fee   numeric(10, 2) := 0;
  v_total          numeric(10, 2);
  v_order_id       uuid;
  v_order_number   text;
  v_customer_name  text;
  v_seen_products  uuid[] := '{}';
  v_product_id     uuid;
begin
  if v_user_id is null or v_user_email is null or btrim(v_user_email) = '' then
    raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception '%', jsonb_build_object('reason', 'empty_cart')::text;
  end if;

  if coalesce(btrim(p_customer ->> 'name'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_name')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'phone'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_phone')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'address'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_address')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'city'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_city')::text;
  end if;

  v_customer_name := btrim(p_customer ->> 'name');
  v_order_number := 'QE-' || extract(year from now())::text || '-' || lpad(nextval('order_number_seq')::text, 6, '0');

  insert into orders (
    order_number, user_id, status, payment_status, payment_method,
    subtotal, shipping_fee, total, currency, lang,
    customer_name, customer_email, customer_phone, shipping_address, notes
  ) values (
    v_order_number, v_user_id, 'pending', 'pending', 'cash_on_delivery',
    0, v_shipping_fee, 0, 'EGP', v_lang,
    v_customer_name, v_user_email, btrim(p_customer ->> 'phone'),
    jsonb_build_object(
      'address', btrim(p_customer ->> 'address'),
      'city', btrim(p_customer ->> 'city'),
      'notes', nullif(btrim(coalesce(p_customer ->> 'notes', '')), '')
    ),
    nullif(btrim(coalesce(p_customer ->> 'notes', '')), '')
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item ->> 'product_id', '')::uuid;
    if v_product_id is null then
      raise exception '%', jsonb_build_object('reason', 'invalid_product')::text;
    end if;

    if v_product_id = any (v_seen_products) then
      raise exception '%', jsonb_build_object('reason', 'duplicate_product', 'product_id', v_product_id)::text;
    end if;
    v_seen_products := array_append(v_seen_products, v_product_id);

    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then
      raise exception '%', jsonb_build_object('reason', 'invalid_quantity', 'product_id', v_product_id)::text;
    end if;

    select * into v_product from products where id = v_product_id for update;

    if not found then
      raise exception '%', jsonb_build_object('reason', 'product_not_found', 'product_id', v_product_id)::text;
    end if;

    if not v_product.is_active then
      raise exception '%', jsonb_build_object('reason', 'product_inactive', 'product_id', v_product_id)::text;
    end if;

    if v_product.stock < v_quantity then
      raise exception '%', jsonb_build_object(
        'reason', 'insufficient_stock', 'product_id', v_product_id, 'available', v_product.stock
      )::text;
    end if;

    v_unit_price := coalesce(v_product.sale_price, v_product.price);
    v_line_subtotal := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_subtotal;

    insert into order_items (
      order_id, product_id, product_name_en, product_name_ar, product_slug,
      product_image, unit_price, quantity, subtotal
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar, v_product.slug,
      (select image_url from product_images where product_id = v_product.id order by sort_order limit 1),
      v_unit_price, v_quantity, v_line_subtotal
    );

    update products set stock = stock - v_quantity where id = v_product.id;
  end loop;

  v_total := v_subtotal + v_shipping_fee;

  update orders set subtotal = v_subtotal, total = v_total, updated_at = now() where id = v_order_id;

  insert into order_status_history (order_id, status, changed_by) values (v_order_id, 'pending', v_user_id);

  insert into order_notifications (order_id, type, recipient_email, subject, body)
  values (
    v_order_id, 'status_changed', v_user_email,
    case when v_lang = 'ar'
      then 'تم استلام طلبك ' || v_order_number
      else 'We''ve received your order ' || v_order_number
    end,
    case when v_lang = 'ar' then
      'مرحبًا ' || v_customer_name || E',\n\n' ||
      'تم استلام طلبك رقم ' || v_order_number || E' وهو الآن قيد المراجعة. سيتم التواصل معك لتأكيده. الدفع نقدًا عند الاستلام.\n\n' ||
      'شكرًا لتسوقك من كوين إيجيبت.'
    else
      'Hi ' || v_customer_name || E',\n\n' ||
      'We''ve received your order ' || v_order_number || E' and it''s now pending confirmation. We''ll be in touch shortly — payment is cash on delivery.\n\n' ||
      'Thank you for shopping with Queen Egypt.'
    end
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping_fee,
    'total', v_total
  );
end;
$$;

-- =================================================================
-- admin_update_order_status() — same signature (p_order_id, p_status), a
-- clean REPLACE. Now enforces an explicit transition table (not just "is
-- this one of the six status strings") and restores stock + records
-- history on cancellation.
-- =================================================================
create or replace function admin_update_order_status(p_order_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order   orders%rowtype;
  v_allowed text[];
begin
  if not is_admin() then
    raise exception '%', jsonb_build_object('reason', 'not_authorized')::text;
  end if;

  if p_status not in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') then
    raise exception '%', jsonb_build_object('reason', 'invalid_status')::text;
  end if;

  select * into v_order from orders where id = p_order_id for update;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  -- Requesting the status the order is already in is a harmless no-op —
  -- return success without re-writing history or re-notifying.
  if p_status = v_order.status then
    return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status);
  end if;

  v_allowed := case v_order.status
    when 'pending' then array['confirmed', 'cancelled']
    when 'confirmed' then array['processing', 'cancelled']
    when 'processing' then array['shipped', 'cancelled']
    when 'shipped' then array['delivered', 'cancelled']
    else array[]::text[] -- delivered, cancelled: terminal, no outgoing transition
  end;

  if not (p_status = any (v_allowed)) then
    raise exception '%', jsonb_build_object(
      'reason', 'invalid_transition', 'from', v_order.status, 'to', p_status
    )::text;
  end if;

  update orders set status = p_status, updated_at = now() where id = p_order_id;

  if p_status = 'cancelled' then
    perform restore_order_stock(p_order_id);
  end if;

  insert into order_status_history (order_id, status, changed_by) values (p_order_id, p_status, auth.uid());

  if p_status in ('confirmed', 'shipped', 'delivered', 'cancelled') then
    insert into order_notifications (order_id, type, recipient_email, subject, body)
    values (
      v_order.id, 'status_changed', v_order.customer_email,
      case when v_order.lang = 'ar'
        then 'تحديث حالة طلبك ' || v_order.order_number
        else 'Update on your order ' || v_order.order_number
      end,
      case when v_order.lang = 'ar' then
        'مرحبًا ' || v_order.customer_name || E',\n\n' ||
        'تم تحديث حالة طلبك رقم ' || v_order.order_number || ' إلى: ' || order_status_label(p_status, 'ar') || E'.\n\n' ||
        'شكرًا لتسوقك من كوين إيجيبت.'
      else
        'Hi ' || v_order.customer_name || E',\n\n' ||
        'Your order ' || v_order.order_number || ' status has been updated to: ' || order_status_label(p_status, 'en') || E'.\n\n' ||
        'Thank you for shopping with Queen Egypt.'
      end
    );
  end if;

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', p_status);
end;
$$;

-- =================================================================
-- cancel_own_order() — the ONLY way a customer can cancel. Narrower than
-- admin's rule: only from pending/confirmed (never processing/shipped/
-- delivered), and only on the caller's own order. A stranger's order id
-- reports "order_not_found", same as a nonexistent one — never reveals
-- that an order exists but belongs to someone else.
-- =================================================================
create or replace function cancel_own_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
begin
  if auth.uid() is null then
    raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
  end if;

  select * into v_order from orders where id = p_order_id for update;

  if not found or v_order.user_id <> auth.uid() then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  if v_order.status not in ('pending', 'confirmed') then
    raise exception '%', jsonb_build_object('reason', 'cancellation_not_allowed', 'status', v_order.status)::text;
  end if;

  update orders set status = 'cancelled', updated_at = now() where id = p_order_id;

  perform restore_order_stock(p_order_id);

  insert into order_status_history (order_id, status, changed_by) values (p_order_id, 'cancelled', auth.uid());

  insert into order_notifications (order_id, type, recipient_email, subject, body)
  values (
    v_order.id, 'status_changed', v_order.customer_email,
    case when v_order.lang = 'ar' then 'تم إلغاء طلبك ' || v_order.order_number else 'Your order ' || v_order.order_number || ' has been cancelled' end,
    case when v_order.lang = 'ar' then
      'مرحبًا ' || v_order.customer_name || E',\n\n' ||
      'تم إلغاء طلبك رقم ' || v_order.order_number || E' بناءً على طلبك.\n\n' ||
      'نأمل أن نراك قريبًا في كوين إيجيبت.'
    else
      'Hi ' || v_order.customer_name || E',\n\n' ||
      'Your order ' || v_order.order_number || E' has been cancelled as requested.\n\n' ||
      'We hope to see you again soon at Queen Egypt.'
    end
  );

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', 'cancelled');
end;
$$;

revoke execute on function cancel_own_order(uuid) from public;
grant execute on function cancel_own_order(uuid) to authenticated;

-- =================================================================
-- admin_mark_cod_payment_collected() — same signature (p_order_id), a
-- clean REPLACE. Adds one guard the original version was missing: a
-- cancelled order was never delivered, so it should never be marked paid
-- either, regardless of what payment_status currently says.
-- =================================================================
create or replace function admin_mark_cod_payment_collected(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
begin
  if not is_admin() then
    raise exception '%', jsonb_build_object('reason', 'not_authorized')::text;
  end if;

  select * into v_order from orders where id = p_order_id for update;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  if v_order.payment_method <> 'cash_on_delivery' then
    raise exception '%', jsonb_build_object('reason', 'not_cash_on_delivery')::text;
  end if;

  if v_order.status = 'cancelled' then
    raise exception '%', jsonb_build_object('reason', 'order_cancelled')::text;
  end if;

  if v_order.payment_status = 'paid' then
    raise exception '%', jsonb_build_object('reason', 'already_paid')::text;
  end if;

  update orders set payment_status = 'paid', updated_at = now()
  where id = p_order_id
  returning * into v_order;

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'payment_status', v_order.payment_status);
end;
$$;

revoke execute on function admin_mark_cod_payment_collected(uuid) from public;
grant execute on function admin_mark_cod_payment_collected(uuid) to authenticated;

-- =================================================================
-- End of order lifecycle migration
-- =================================================================
