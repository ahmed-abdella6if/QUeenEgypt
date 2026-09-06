-- =============================================================
-- Queen Egypt — Stage 6: Orders, Checkout, Paymob
-- =============================================================
-- New tables only. supabase/schema.sql (Stage 1: categories, products,
-- product_images) is untouched — this migration references those tables
-- but never alters them.
--
-- Scope: orders, order_items (immutable product snapshots), payment_events
-- (webhook idempotency log), the create_order() RPC that atomically
-- validates + prices + creates an order + decrements stock, and RLS that
-- lets a customer read only their own orders. No admin policies yet —
-- those arrive in a later stage, per the brief.
-- =============================================================

-- ---------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------
-- status/payment_status are plain text + check constraints (not native
-- Postgres enums) to match this project's existing style (see
-- categories/products in schema.sql) and because adding a future status
-- only needs a constraint change, not ALTER TYPE.
create table if not exists orders (
  id                    uuid primary key default gen_random_uuid(),
  order_number          text not null unique,
  user_id               uuid not null references auth.users (id) on delete restrict,

  status                text not null default 'pending_payment'
    check (status in ('pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_status        text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  payment_method        text not null default 'paymob'
    check (payment_method in ('paymob')),

  -- Authoritative money — always computed server-side in create_order(),
  -- never trusted from the client. EGP only, numeric(10,2) to match
  -- products.price/sale_price in schema.sql.
  subtotal              numeric(10, 2) not null,
  shipping_fee          numeric(10, 2) not null default 0,
  total                 numeric(10, 2) not null,
  currency              text not null default 'EGP',

  -- Customer/shipping snapshot for this order. customer_email is always
  -- the authenticated user's own JWT email (see create_order()) — never
  -- client-supplied, so no one can place an order under another identity.
  customer_name         text not null,
  customer_email        text not null,
  customer_phone        text not null,
  shipping_address      jsonb not null,
  notes                 text,

  -- Paymob linkage. paymob_order_id is set right after intention creation;
  -- paymob_transaction_id is set by the verified webhook and is what makes
  -- webhook processing idempotent (see payment_events below).
  paymob_order_id       text,
  paymob_transaction_id text,

  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint orders_subtotal_non_negative check (subtotal >= 0),
  constraint orders_shipping_fee_non_negative check (shipping_fee >= 0),
  constraint orders_total_non_negative check (total >= 0),
  constraint orders_customer_name_not_blank check (btrim(customer_name) <> ''),
  constraint orders_customer_email_not_blank check (btrim(customer_email) <> ''),
  constraint orders_customer_phone_not_blank check (btrim(customer_phone) <> '')
);

create index if not exists idx_orders_user_id on orders (user_id);
create index if not exists idx_orders_order_number on orders (order_number);
create unique index if not exists uq_orders_paymob_transaction_id
  on orders (paymob_transaction_id) where paymob_transaction_id is not null;

drop trigger if exists trg_orders_updated_at on orders;
create trigger trg_orders_updated_at
  before update on orders
  for each row
  execute function set_updated_at();

-- ---------------------------------------------------------------
-- order_items
-- ---------------------------------------------------------------
-- Full product snapshot at purchase time. Never re-joined to products for
-- display — if a product is later renamed, re-priced, or deleted, historical
-- orders must still show what the customer actually bought and paid.
create table if not exists order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references orders (id) on delete cascade,
  product_id       uuid references products (id) on delete set null,

  product_name_en  text not null,
  product_name_ar  text not null,
  product_slug     text not null,
  product_image    text,

  unit_price       numeric(10, 2) not null,
  quantity         integer not null,
  subtotal         numeric(10, 2) not null,

  created_at       timestamptz not null default now(),

  constraint order_items_quantity_positive check (quantity > 0),
  constraint order_items_unit_price_non_negative check (unit_price >= 0),
  constraint order_items_subtotal_non_negative check (subtotal >= 0)
);

create index if not exists idx_order_items_order_id on order_items (order_id);
create index if not exists idx_order_items_product_id on order_items (product_id);

-- ---------------------------------------------------------------
-- payment_events
-- ---------------------------------------------------------------
-- Pure webhook idempotency log. The webhook handler does
-- `insert ... on conflict (paymob_transaction_id) do nothing returning id` —
-- if Paymob retries the same callback, the insert is a no-op and processing
-- stops there, so an order is never double-paid or double-decremented.
-- RLS is enabled with NO policies at all: only the service-role webhook
-- function ever touches this table.
create table if not exists payment_events (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid references orders (id) on delete set null,
  paymob_transaction_id text not null,
  event_type            text not null,
  payload               jsonb,
  created_at            timestamptz not null default now(),

  constraint uq_payment_events_transaction unique (paymob_transaction_id)
);

create index if not exists idx_payment_events_order_id on payment_events (order_id);

-- ---------------------------------------------------------------
-- Order numbers — QE-<year>-<6 digit sequence>, e.g. QE-2026-000123.
-- The uuid stays the internal id; this is only the public-facing label.
-- ---------------------------------------------------------------
create sequence if not exists order_number_seq;

-- ---------------------------------------------------------------
-- create_order() — the atomic core of checkout.
-- ---------------------------------------------------------------
-- security definer so it can bypass RLS to write orders/order_items/stock
-- (there is deliberately no INSERT policy for the authenticated role on
-- either table — this function is the only write path). Runs as a single
-- Postgres function call, so it is already one transaction: any raised
-- exception rolls back everything in it (the order row, its items, and any
-- stock decrements already applied in the same call).
--
-- p_items: jsonb array of {"product_id": uuid, "quantity": int}
-- p_customer: jsonb object of {"name","phone","address","city","notes"}
--   — "email" is deliberately not read from here; customer_email is always
--   the caller's own authenticated email (auth.jwt() ->> 'email'), so a
--   customer can never place an order under another identity.
--
-- On any validation failure, raises an exception whose message is a JSON
-- string {"reason": "...", "product_id": "..."} — the checkout Edge
-- Function parses this into a specific, translatable error for the customer
-- (e.g. "this product just sold out") instead of a generic failure.
create or replace function create_order(p_items jsonb, p_customer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id        uuid := auth.uid();
  v_user_email     text := auth.jwt() ->> 'email';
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
    subtotal, shipping_fee, total, currency,
    customer_name, customer_email, customer_phone, shipping_address, notes
  ) values (
    v_order_number, v_user_id, 'pending_payment', 'pending', 'paymob',
    0, v_shipping_fee, 0, 'EGP',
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

    -- Row lock: two customers racing for the last unit of the same product
    -- serialize here, so stock can never go negative under concurrency.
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

    -- Authoritative price, read from the locked row — never from the client.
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

-- Only signed-in customers may even attempt this — anonymous callers are
-- also rejected inside the function itself (defense in depth).
revoke execute on function create_order(jsonb, jsonb) from public;
grant execute on function create_order(jsonb, jsonb) to authenticated;

-- =================================================================
-- Row Level Security
-- =================================================================
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payment_events enable row level security;

drop policy if exists "Users can read own orders" on orders;
create policy "Users can read own orders"
  on orders
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can read own order items" on order_items;
create policy "Users can read own order items"
  on order_items
  for select
  using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
      and orders.user_id = auth.uid()
    )
  );

-- No insert/update/delete policy is defined for orders, order_items, or
-- payment_events for the authenticated role — this is a deliberate
-- default-deny. The only write paths are create_order() (security definer)
-- and the paymob-webhook Edge Function (service-role key, bypasses RLS).
-- A customer can read their own order but cannot create, edit, or delete
-- one directly, and cannot read or modify anyone else's.

-- =================================================================
-- End of Stage 6 migration
-- =================================================================
