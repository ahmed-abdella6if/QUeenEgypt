-- =============================================================
-- Queen Egypt — Remove checkout email; guest orders track by phone
-- =============================================================
-- The store doesn't send order emails, so there's no reason to collect one
-- at checkout anymore. Three things change:
--
-- 1. orders.customer_email becomes nullable — a guest order no longer has
--    one at all. A signed-in customer's order still gets their verified
--    session email for free (no form field involved), so that column stays
--    populated for them; it's purely optional now, not gone.
--
-- 2. create_order()/admin_update_order_status()/cancel_own_order() no
--    longer insert anything into order_notifications — there is no email
--    provider call left in the checkout/fulfillment path at all. The table
--    and the send-order-notifications Edge Function are left in place
--    (harmless, unused) rather than dropped, in case a real notification
--    channel is wired up later; nothing will ever be enqueued into it from
--    here on.
--
-- 3. track_guest_order(p_order_number, p_phone) replaces the email-based
--    lookup — same shape (order number + one more thing only the customer
--    would know), same generic "order_not_found" on any mismatch, same
--    "only ever considers guest rows" scoping. Phone numbers are compared
--    by their last 10 digits so "01005482209", "+201005482209" and
--    "0020 100 548 2209" all match the same stored number regardless of
--    which format the customer types.
-- =============================================================

alter table orders alter column customer_email drop not null;

-- =================================================================
-- create_order() — same signature (p_items, p_customer, p_lang). A guest
-- order's email is simply never collected or stored anymore (always null);
-- a signed-in order still uses the verified session email, unchanged. The
-- "we've received your order" notification insert is gone.
-- =================================================================
create or replace function create_order(p_items jsonb, p_customer jsonb, p_lang text default 'en')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id             uuid := auth.uid();
  v_auth_email          text := auth.jwt() ->> 'email';
  v_order_email         text;
  v_lang                text := case when p_lang in ('en', 'ar') then p_lang else 'en' end;
  v_item                jsonb;
  v_product             products%rowtype;
  v_size                product_sizes%rowtype;
  v_has_sizes           boolean;
  v_size_id             uuid;
  v_size_label          text;
  v_color_id            uuid;
  v_color_label         text;
  v_quantity            integer;
  v_unit_price          numeric(10, 2);
  v_line_subtotal       numeric(10, 2);
  v_subtotal            numeric(10, 2) := 0;
  v_shipping_fee        numeric(10, 2) := 0;
  v_total               numeric(10, 2);
  v_order_id            uuid;
  v_order_number        text;
  v_customer_name       text;
  v_seen_keys           text[] := '{}';
  v_dedup_key           text;
  v_product_id          uuid;
  v_set_selections_in   jsonb;
  v_selection            jsonb;
  v_set_item_id         uuid;
  v_option_id           uuid;
  v_set_item_label_en   text;
  v_set_item_label_ar   text;
  v_option_label        text;
  v_set_selections      jsonb;
begin
  if v_user_id is not null then
    -- Signed-in: the order email is always the verified session email,
    -- never anything the client sends — unchanged from before this stage.
    if v_auth_email is null or btrim(v_auth_email) = '' then
      raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
    end if;
    v_order_email := v_auth_email;
  else
    -- Guest checkout: no email is collected at all anymore.
    v_order_email := null;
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
    v_customer_name, v_order_email, btrim(p_customer ->> 'phone'),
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

    v_size_id := nullif(v_item ->> 'size_id', '')::uuid;
    v_color_id := nullif(v_item ->> 'color_id', '')::uuid;

    v_dedup_key := v_product_id::text || ':' || coalesce(v_size_id::text, 'none');
    if v_dedup_key = any (v_seen_keys) then
      raise exception '%', jsonb_build_object('reason', 'duplicate_product', 'product_id', v_product_id)::text;
    end if;
    v_seen_keys := array_append(v_seen_keys, v_dedup_key);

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

    select exists (select 1 from product_sizes where product_id = v_product.id) into v_has_sizes;
    v_size_label := null;
    v_color_label := null;

    if v_has_sizes then
      if v_size_id is null then
        raise exception '%', jsonb_build_object('reason', 'size_required', 'product_id', v_product_id)::text;
      end if;

      select * into v_size from product_sizes where id = v_size_id and product_id = v_product.id for update;
      if not found then
        raise exception '%', jsonb_build_object('reason', 'size_not_found', 'product_id', v_product_id)::text;
      end if;

      if v_size.stock < v_quantity then
        raise exception '%', jsonb_build_object(
          'reason', 'insufficient_stock', 'product_id', v_product_id, 'size_id', v_size_id, 'available', v_size.stock
        )::text;
      end if;

      v_unit_price := coalesce(v_size.sale_price, v_size.price);
      v_size_label := v_size.label;
    else
      v_size_id := null;

      if v_product.stock < v_quantity then
        raise exception '%', jsonb_build_object(
          'reason', 'insufficient_stock', 'product_id', v_product_id, 'available', v_product.stock
        )::text;
      end if;

      v_unit_price := coalesce(v_product.sale_price, v_product.price);
    end if;

    if v_color_id is not null then
      select label into v_color_label from product_colors where id = v_color_id and product_id = v_product.id;
      if v_color_label is null then
        raise exception '%', jsonb_build_object('reason', 'color_not_found', 'product_id', v_product_id)::text;
      end if;
    end if;

    v_set_selections_in := coalesce(v_item -> 'set_selections', '[]'::jsonb);
    v_set_selections := '[]'::jsonb;

    if jsonb_typeof(v_set_selections_in) = 'array' then
      for v_selection in select * from jsonb_array_elements(v_set_selections_in)
      loop
        v_set_item_id := nullif(v_selection ->> 'item_id', '')::uuid;
        v_option_id := nullif(v_selection ->> 'option_id', '')::uuid;
        if v_set_item_id is null or v_option_id is null then
          continue;
        end if;

        select label_en, label_ar into v_set_item_label_en, v_set_item_label_ar
          from product_set_items where id = v_set_item_id and product_id = v_product.id;
        if v_set_item_label_en is null then
          raise exception '%', jsonb_build_object('reason', 'set_item_not_found', 'product_id', v_product_id)::text;
        end if;

        select label into v_option_label
          from product_set_item_options where id = v_option_id and set_item_id = v_set_item_id;
        if v_option_label is null then
          raise exception '%', jsonb_build_object('reason', 'set_option_not_found', 'product_id', v_product_id)::text;
        end if;

        v_set_selections := v_set_selections || jsonb_build_object(
          'item_label_en', v_set_item_label_en,
          'item_label_ar', v_set_item_label_ar,
          'option_label', v_option_label
        );
      end loop;
    end if;

    v_line_subtotal := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_subtotal;

    insert into order_items (
      order_id, product_id, product_name_en, product_name_ar, product_slug,
      product_image, unit_price, quantity, subtotal,
      size_id, size_label, color_id, color_label, set_selections
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar, v_product.slug,
      coalesce(
        (select image_url from product_images where product_id = v_product.id and color_id = v_color_id order by sort_order limit 1),
        (select image_url from product_images where product_id = v_product.id and color_id is null order by sort_order limit 1)
      ),
      v_unit_price, v_quantity, v_line_subtotal,
      v_size_id, v_size_label, v_color_id, v_color_label,
      case when jsonb_array_length(v_set_selections) = 0 then null else v_set_selections end
    );

    if v_has_sizes then
      update product_sizes set stock = stock - v_quantity where id = v_size_id;
    else
      update products set stock = stock - v_quantity where id = v_product.id;
    end if;
  end loop;

  v_total := v_subtotal + v_shipping_fee;

  update orders set subtotal = v_subtotal, total = v_total, updated_at = now() where id = v_order_id;

  insert into order_status_history (order_id, status, changed_by) values (v_order_id, 'pending', v_user_id);

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping_fee,
    'total', v_total,
    'is_guest', v_user_id is null
  );
end;
$$;

-- =================================================================
-- admin_update_order_status() — same signature, no notification insert.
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

  if p_status = v_order.status then
    return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status);
  end if;

  v_allowed := case v_order.status
    when 'pending' then array['confirmed', 'cancelled']
    when 'confirmed' then array['processing', 'cancelled']
    when 'processing' then array['shipped', 'cancelled']
    when 'shipped' then array['delivered', 'cancelled']
    else array[]::text[]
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

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', p_status);
end;
$$;

-- =================================================================
-- cancel_own_order() — same signature, no notification insert.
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

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', 'cancelled');
end;
$$;

-- =================================================================
-- track_guest_order() — order number + phone instead of order number +
-- email. Both sides are reduced to their last 10 digits before comparing,
-- so "01005482209", "+201005482209" and "0020 100 548 2209" all resolve to
-- the same match regardless of formatting.
-- =================================================================
-- Postgres refuses to rename a parameter via CREATE OR REPLACE (even
-- though the types are unchanged) — drop first so this cleanly replaces
-- the email-based version rather than erroring.
drop function if exists track_guest_order(text, text);

create function track_guest_order(p_order_number text, p_phone text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_order        orders%rowtype;
  v_phone_digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_order_number text := nullif(btrim(coalesce(p_order_number, '')), '');
begin
  if v_phone_digits = '' or v_order_number is null then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  select * into v_order from orders
  where order_number = v_order_number
    and user_id is null
    and right(regexp_replace(coalesce(customer_phone, ''), '\D', '', 'g'), 10) = v_phone_digits;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  return jsonb_build_object(
    'id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status,
    'payment_status', v_order.payment_status, 'payment_method', v_order.payment_method,
    'subtotal', v_order.subtotal, 'shipping_fee', v_order.shipping_fee, 'total', v_order.total,
    'currency', v_order.currency, 'customer_name', v_order.customer_name,
    'customer_email', v_order.customer_email, 'customer_phone', v_order.customer_phone,
    'shipping_address', v_order.shipping_address, 'notes', v_order.notes,
    'created_at', v_order.created_at, 'updated_at', v_order.updated_at,
    'order_items', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', id, 'product_id', product_id, 'product_name_en', product_name_en,
          'product_name_ar', product_name_ar, 'product_slug', product_slug,
          'product_image', product_image, 'unit_price', unit_price,
          'quantity', quantity, 'subtotal', subtotal,
          'size_label', size_label, 'color_label', color_label, 'set_selections', set_selections
        ) order by created_at
      ), '[]'::jsonb)
      from order_items where order_id = v_order.id
    ),
    'order_status_history', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', id, 'status', status, 'created_at', created_at) order by created_at
      ), '[]'::jsonb)
      from order_status_history where order_id = v_order.id
    )
  );
end;
$$;

-- Dropping the old function above also dropped its grants — restore them,
-- same as the original (callable signed-out, which is the entire point).
revoke execute on function track_guest_order(text, text) from public;
grant execute on function track_guest_order(text, text) to anon, authenticated;
