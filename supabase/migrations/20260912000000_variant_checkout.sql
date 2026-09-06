-- =============================================================
-- Queen Egypt — Wire product sizes/colors into checkout
-- =============================================================
-- product_sizes/product_colors (20260911000000_product_variants.sql) let
-- an admin define them; this migration is what makes a customer's choice
-- actually count at checkout. Three changes, all additive:
--
-- 1. order_items gets size_id/size_label/color_id/color_label. Label
--    columns are permanent snapshots (survive the size/color row itself
--    being deleted later) — same pattern as product_name_en/product_slug
--    already use for the product itself. The id columns are ON DELETE SET
--    NULL, kept alongside the label specifically so restore_order_stock()
--    below knows exactly which stock bucket to credit back.
--
-- 2. create_order(): a product that HAS sizes now REQUIRES a size_id per
--    item (raises "size_required" otherwise) — price and stock both come
--    from that size row, never from the product's own price/stock once
--    sizes exist. A product with no sizes behaves exactly as before
--    (product-level price/stock, no size_id needed). Two cart lines for
--    the same product in different sizes are no longer "duplicate_product"
--    — only a repeated (product_id, size_id) pair is. color_id is
--    optional, never affects price/stock, and is just resolved to its
--    label for the order snapshot and for picking which color's photo is
--    saved on the order item.
--
-- 3. restore_order_stock(): a cancelled order item with a size_id credits
--    that size's stock, not the product's — otherwise cancelling an order
--    for "24cm" would silently (and wrongly) restock the product row
--    instead of the size that was actually sold.
-- =============================================================

alter table order_items add column if not exists size_id uuid references product_sizes (id) on delete set null;
alter table order_items add column if not exists size_label text;
alter table order_items add column if not exists color_id uuid references product_colors (id) on delete set null;
alter table order_items add column if not exists color_label text;

create or replace function restore_order_stock(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
begin
  for v_item in
    select product_id, size_id, quantity from order_items
    where order_id = p_order_id and product_id is not null
  loop
    if v_item.size_id is not null then
      update product_sizes set stock = stock + v_item.quantity where id = v_item.size_id;
    else
      update products set stock = stock + v_item.quantity where id = v_item.product_id;
    end if;
  end loop;
end;
$$;

create or replace function create_order(p_items jsonb, p_customer jsonb, p_lang text default 'en')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id        uuid := auth.uid();
  v_auth_email     text := auth.jwt() ->> 'email';
  v_order_email    text;
  v_lang           text := case when p_lang in ('en', 'ar') then p_lang else 'en' end;
  v_item           jsonb;
  v_product        products%rowtype;
  v_size           product_sizes%rowtype;
  v_has_sizes      boolean;
  v_size_id        uuid;
  v_size_label     text;
  v_color_id       uuid;
  v_color_label    text;
  v_quantity       integer;
  v_unit_price     numeric(10, 2);
  v_line_subtotal  numeric(10, 2);
  v_subtotal       numeric(10, 2) := 0;
  v_shipping_fee   numeric(10, 2) := 0;
  v_total          numeric(10, 2);
  v_order_id       uuid;
  v_order_number   text;
  v_customer_name  text;
  v_seen_keys      text[] := '{}';
  v_dedup_key      text;
  v_product_id     uuid;
begin
  if v_user_id is not null then
    if v_auth_email is null or btrim(v_auth_email) = '' then
      raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
    end if;
    v_order_email := v_auth_email;
  else
    v_order_email := nullif(btrim(coalesce(p_customer ->> 'email', '')), '');
    if v_order_email is null or v_order_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception '%', jsonb_build_object('reason', 'invalid_customer_email')::text;
    end if;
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

    -- Two lines for the same product in different sizes are legitimate,
    -- not a duplicate — so the same product_id alone is no longer enough
    -- to flag one.
    v_dedup_key := v_product_id::text || ':' || coalesce(v_size_id::text, 'none');
    if v_dedup_key = any (v_seen_keys) then
      raise exception '%', jsonb_build_object('reason', 'duplicate_product', 'product_id', v_product_id)::text;
    end if;
    v_seen_keys := array_append(v_seen_keys, v_dedup_key);

    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then
      raise exception '%', jsonb_build_object('reason', 'invalid_quantity', 'product_id', v_product_id)::text;
    end if;

    -- Row lock: two customers racing for the last unit of the same product
    -- serialize here, so stock can never go negative under concurrency.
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
      -- No size_id is expected or used here — a plain single-price
      -- product keeps working exactly as it always has.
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

    v_line_subtotal := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_subtotal;

    insert into order_items (
      order_id, product_id, product_name_en, product_name_ar, product_slug,
      product_image, unit_price, quantity, subtotal,
      size_id, size_label, color_id, color_label
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar, v_product.slug,
      coalesce(
        (select image_url from product_images where product_id = v_product.id and color_id = v_color_id order by sort_order limit 1),
        (select image_url from product_images where product_id = v_product.id and color_id is null order by sort_order limit 1)
      ),
      v_unit_price, v_quantity, v_line_subtotal,
      v_size_id, v_size_label, v_color_id, v_color_label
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

  insert into order_notifications (order_id, type, recipient_email, subject, body)
  values (
    v_order_id, 'status_changed', v_order_email,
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
    'total', v_total,
    'is_guest', v_user_id is null
  );
end;
$$;
