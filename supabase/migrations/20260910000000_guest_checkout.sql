-- =============================================================
-- Queen Egypt — Stage 10: Guest checkout
-- =============================================================
-- Lets a customer place a COD order without an account. Two changes:
--
-- 1. orders.user_id becomes nullable — a guest order has no owning
--    Supabase Auth user. Every other column, index, and the FK itself
--    (`references auth.users(id) on delete restrict`) are unchanged; a
--    nullable FK column simply allows null, it doesn't weaken the
--    constraint for the rows that do have a user_id.
--
-- 2. create_order() (create-or-replace, same signature — see
--    20260908000000_order_lifecycle.sql for the version this replaces):
--    when auth.uid() is null, it now requires and validates a
--    customer-supplied email instead of raising "not_authenticated".
--    When auth.uid() IS present, behavior is byte-for-byte identical to
--    before — the order's email still comes only from the verified JWT
--    (auth.jwt() ->> 'email'), never from client input, so a logged-in
--    customer can still never place an order under another identity.
--
-- New: track_guest_order(order_number, email) — the ONLY way a guest
-- order is ever read back. It is NOT a relaxed RLS policy (the existing
-- "Users can read own orders" / "Admins can read all orders" policies on
-- orders/order_items/order_status_history are completely untouched, and a
-- guest order is still unreachable through them — auth.uid() = user_id is
-- never true when user_id is null). Instead it's a narrow, audited
-- security-definer function: it requires an EXACT order_number AND
-- customer_email match, only ever considers rows where user_id is null
-- (so this can never become a back door into a real account's orders, no
-- matter what email is guessed), and on any mismatch raises the same
-- generic "order_not_found" either way — it never reveals whether the
-- order number or the email was the wrong part.
-- =============================================================

alter table orders alter column user_id drop not null;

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
  if v_user_id is not null then
    -- Signed-in: the order email is always the verified session email,
    -- never anything the client sends — unchanged from before this stage.
    if v_auth_email is null or btrim(v_auth_email) = '' then
      raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
    end if;
    v_order_email := v_auth_email;
  else
    -- Guest checkout: no session to trust, so a validated email from the
    -- checkout form is required instead.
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

-- create_order() already had an "anon = execute" grant at the Postgres
-- level (a platform default applied to every new function, independent of
-- the explicit "grant ... to authenticated" in every prior migration —
-- the same thing is true of is_admin() and the admin RPCs). It was never
-- exploitable before now because the function's own body unconditionally
-- rejected a null auth.uid() — that check is now conditional (see above),
-- so this grant needs to be genuinely intentional rather than an
-- unexamined side effect. Making it explicit here, in the same place the
-- behavior it enables was added.
revoke execute on function create_order(jsonb, jsonb, text) from public;
grant execute on function create_order(jsonb, jsonb, text) to anon, authenticated;

-- =================================================================
-- track_guest_order() — the only read path for a guest's own order.
-- =================================================================
create or replace function track_guest_order(p_order_number text, p_email text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_order        orders%rowtype;
  v_email        text := nullif(btrim(lower(coalesce(p_email, ''))), '');
  v_order_number text := nullif(btrim(coalesce(p_order_number, '')), '');
begin
  if v_email is null or v_order_number is null then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  select * into v_order from orders
  where order_number = v_order_number
    and user_id is null
    and lower(customer_email) = v_email;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'payment_method', v_order.payment_method,
    'subtotal', v_order.subtotal,
    'shipping_fee', v_order.shipping_fee,
    'total', v_order.total,
    'currency', v_order.currency,
    'customer_name', v_order.customer_name,
    'customer_email', v_order.customer_email,
    'customer_phone', v_order.customer_phone,
    'shipping_address', v_order.shipping_address,
    'notes', v_order.notes,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'order_items', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', id, 'product_id', product_id, 'product_name_en', product_name_en,
          'product_name_ar', product_name_ar, 'product_slug', product_slug,
          'product_image', product_image, 'unit_price', unit_price,
          'quantity', quantity, 'subtotal', subtotal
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

-- Callable signed-out (anon) — that's the entire point — as well as
-- signed-in (a logged-in visitor typing someone else's guest order number
-- still only gets it back if they also know the exact email on it).
revoke execute on function track_guest_order(text, text) from public;
grant execute on function track_guest_order(text, text) to anon, authenticated;
