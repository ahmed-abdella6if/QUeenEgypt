-- =============================================================
-- Queen Egypt — Order Notifications (queue only)
-- =============================================================
-- Builds the notification TRIGGER + QUEUE + bilingual CONTENT for two
-- customer-facing events (payment confirmed, fulfillment status changed).
-- Deliberately does NOT call any email provider — no provider account
-- exists yet. order_notifications is a complete, functional audit log on
-- its own (every row here is a real thing that should be sent); wiring an
-- actual send is a later, separate step once a provider is chosen — at
-- that point something reads `status = 'pending'` rows and calls the
-- provider, then marks them 'sent' or 'failed'. Nothing else about this
-- migration is half-finished.
--
-- Apply this AFTER 20260904000000_orders_checkout.sql and
-- 20260905000000_admin_portal.sql — it alters orders and extends
-- admin_update_order_status(), and reuses is_admin().
-- =============================================================

-- ---------------------------------------------------------------
-- orders.lang — which language to write notification content in.
-- ---------------------------------------------------------------
-- The checkout Edge Function already threads the customer's active
-- language through for the Paymob redirect URL but never persisted it —
-- this captures it on the order itself so notification content (and any
-- future customer-facing order comms) can be written in the right language.
alter table orders add column if not exists lang text not null default 'en' check (lang in ('en', 'ar'));

-- ---------------------------------------------------------------
-- create_order() — extended with p_lang. The old 2-argument signature is
-- dropped first so this REPLACES it rather than creating an ambiguous
-- overload (Postgres identifies functions by name + parameter list, and
-- p_lang having a default would otherwise let both versions match a
-- 2-argument call).
-- ---------------------------------------------------------------
drop function if exists create_order(jsonb, jsonb);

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

  v_order_number := 'QE-' || extract(year from now())::text || '-' || lpad(nextval('order_number_seq')::text, 6, '0');

  insert into orders (
    order_number, user_id, status, payment_status, payment_method,
    subtotal, shipping_fee, total, currency, lang,
    customer_name, customer_email, customer_phone, shipping_address, notes
  ) values (
    v_order_number, v_user_id, 'pending_payment', 'pending', 'paymob',
    0, v_shipping_fee, 0, 'EGP', v_lang,
    btrim(p_customer ->> 'name'), v_user_email, btrim(p_customer ->> 'phone'),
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

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping_fee,
    'total', v_total
  );
end;
$$;

revoke execute on function create_order(jsonb, jsonb, text) from public;
grant execute on function create_order(jsonb, jsonb, text) to authenticated;

-- =================================================================
-- order_notifications — the queue/audit log.
-- =================================================================
create table if not exists order_notifications (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references orders (id) on delete cascade,
  type             text not null check (type in ('order_paid', 'status_changed')),
  recipient_email  text not null,
  subject          text not null,
  body             text not null,
  status           text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  error            text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz
);

create index if not exists idx_order_notifications_order_id on order_notifications (order_id);
create index if not exists idx_order_notifications_status on order_notifications (status);

alter table order_notifications enable row level security;

drop policy if exists "Admins can read notifications" on order_notifications;
create policy "Admins can read notifications"
  on order_notifications for select using (is_admin());

-- No insert/update/delete policy for anyone via RLS. Rows are written only
-- by create_order()/admin_update_order_status() (security definer) and the
-- paymob-webhook Edge Function (service role) — never directly by a
-- customer or, notably, by the admin frontend either (the admin UI only
-- ever reads this log).

-- =================================================================
-- order_status_label() — shared by notification content here and mirrors
-- the "orderStatus.*" i18n keys the frontend already uses, so an email and
-- the admin UI never disagree about what a status is called.
-- =================================================================
create or replace function order_status_label(p_status text, p_lang text)
returns text
language sql
immutable
as $$
  select case p_lang
    when 'ar' then case p_status
      when 'pending_payment' then 'بانتظار الدفع'
      when 'confirmed' then 'مؤكد'
      when 'processing' then 'قيد التجهيز'
      when 'shipped' then 'تم الشحن'
      when 'delivered' then 'تم التوصيل'
      when 'cancelled' then 'ملغى'
      else p_status
    end
    else case p_status
      when 'pending_payment' then 'Pending Payment'
      when 'confirmed' then 'Confirmed'
      when 'processing' then 'Processing'
      when 'shipped' then 'Shipped'
      when 'delivered' then 'Delivered'
      when 'cancelled' then 'Cancelled'
      else p_status
    end
  end;
$$;

-- =================================================================
-- admin_update_order_status() — extended to enqueue a "status_changed"
-- notification for customer-meaningful transitions only (not every
-- fulfillment status is worth emailing about).
-- =================================================================
create or replace function admin_update_order_status(p_order_id uuid, p_status text)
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

  if p_status not in ('pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') then
    raise exception '%', jsonb_build_object('reason', 'invalid_status')::text;
  end if;

  update orders
  set status = p_status, updated_at = now()
  where id = p_order_id
  returning * into v_order;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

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
        'تم تحديث حالة طلبك رقم ' || v_order.order_number || ' إلى: ' || order_status_label(v_order.status, 'ar') || E'.\n\n' ||
        'شكرًا لتسوقك من كوين إيجيبت.'
      else
        'Hi ' || v_order.customer_name || E',\n\n' ||
        'Your order ' || v_order.order_number || ' status has been updated to: ' || order_status_label(v_order.status, 'en') || E'.\n\n' ||
        'Thank you for shopping with Queen Egypt.'
      end
    );
  end if;

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status);
end;
$$;

revoke execute on function admin_update_order_status(uuid, text) from public;
grant execute on function admin_update_order_status(uuid, text) to authenticated;

-- =================================================================
-- End of order notifications migration
-- =================================================================
