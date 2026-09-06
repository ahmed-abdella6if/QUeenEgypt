-- =============================================================
-- Queen Egypt — Cash on Delivery (replaces Paymob)
-- =============================================================
-- New file only — does not edit the already-applied Stage 6/7/
-- notifications migrations. `orders` was empty at the time of writing this
-- (confirmed live with `select count(*) from orders` before applying), so
-- narrowing the payment_method constraint is safe — nothing to migrate.
--
-- paymob_order_id / paymob_transaction_id columns are left in place
-- (nullable, simply never populated going forward) rather than dropped —
-- no reason to lose schema history over two unused nullable columns.
-- =============================================================

-- ---------------------------------------------------------------
-- payment_method — cash_on_delivery replaces paymob as the only option.
-- ---------------------------------------------------------------
alter table orders drop constraint if exists orders_payment_method_check;
alter table orders add constraint orders_payment_method_check
  check (payment_method in ('cash_on_delivery'));
alter table orders alter column payment_method set default 'cash_on_delivery';

-- ---------------------------------------------------------------
-- create_order() — same signature as the notifications migration
-- (p_items, p_customer, p_lang), so this is a clean REPLACE, no overload.
-- Changes: payment_method is always 'cash_on_delivery'; orders now start
-- "confirmed" immediately (no online payment gate to wait behind); and the
-- "order confirmed" notification is queued right here, since there's no
-- payment webhook left to do it afterward — confirmation now happens the
-- moment the order is placed, not the moment payment clears.
-- ---------------------------------------------------------------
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
    v_order_number, v_user_id, 'confirmed', 'pending', 'cash_on_delivery',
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

  insert into order_notifications (order_id, type, recipient_email, subject, body)
  values (
    v_order_id, 'status_changed', v_user_email,
    case when v_lang = 'ar'
      then 'تم تأكيد طلبك ' || v_order_number
      else 'Your order ' || v_order_number || ' is confirmed'
    end,
    case when v_lang = 'ar' then
      'مرحبًا ' || v_customer_name || E',\n\n' ||
      'تم استلام طلبك رقم ' || v_order_number || E' بنجاح. سيتم التواصل معك لتأكيد التوصيل. الدفع نقدًا عند الاستلام.\n\n' ||
      'شكرًا لتسوقك من كوين إيجيبت.'
    else
      'Hi ' || v_customer_name || E',\n\n' ||
      'We''ve received your order ' || v_order_number || E'. We''ll be in touch to arrange delivery — payment is cash on delivery.\n\n' ||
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

-- ---------------------------------------------------------------
-- admin_mark_cod_payment_collected() — the only way payment_status
-- becomes 'paid' now that there's no payment gateway webhook. Admin is the
-- only party who can confirm cash was actually collected, so (unlike
-- Paymob, where admin was explicitly barred from ever setting this) admin
-- setting this is correct here — but it still goes through a narrow,
-- validated, security-definer function rather than a raw UPDATE policy:
-- refuses on non-COD orders, refuses if already paid, touches only
-- payment_status + updated_at.
-- ---------------------------------------------------------------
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

  select * into v_order from orders where id = p_order_id;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  if v_order.payment_method <> 'cash_on_delivery' then
    raise exception '%', jsonb_build_object('reason', 'not_cash_on_delivery')::text;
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
-- End of cash-on-delivery migration
-- =================================================================
