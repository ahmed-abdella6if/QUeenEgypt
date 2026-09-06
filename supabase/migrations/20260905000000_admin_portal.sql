-- =============================================================
-- Queen Egypt — Stage 7: Admin Portal
-- =============================================================
-- New tables/policies only. supabase/schema.sql (Stage 1) and
-- 20260904000000_orders_checkout.sql (Stage 6) are untouched — this
-- migration only ADDS permissive policies alongside the existing ones.
-- Postgres OR-combines permissive policies for the same command, so a
-- non-admin's access is exactly what it was before: the new admin
-- policies simply evaluate false for them and contribute nothing.
--
-- Apply this AFTER 20260904000000_orders_checkout.sql — it references
-- orders/order_items.
-- =============================================================

-- =================================================================
-- admin_users — the ONLY source of truth for who is an admin.
-- =================================================================
-- RLS is enabled with ZERO policies: nobody can read this table through
-- PostgREST, admin or not. The only way in is direct DB access (Supabase
-- SQL editor / service role) to insert the first admin, and the is_admin()
-- function below (which bypasses this table's RLS because it runs as its
-- own security-definer owner, not as the calling role).
create table if not exists admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table admin_users enable row level security;
-- Deliberately no policies here — see comment above.

-- =================================================================
-- is_admin() — the single authorization check every admin RLS policy
-- and RPC in this migration is built on.
-- =================================================================
-- No parameter: it can only ever answer "is the CALLING user an admin,"
-- via auth.uid() — never anyone else's, so it can't be used as an oracle
-- to probe other accounts' admin status.
create or replace function is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from admin_users
    where user_id = auth.uid() and is_active = true
  );
$$;

-- Signed-out visitors can't even call this.
revoke execute on function is_admin() from public;
grant execute on function is_admin() to authenticated;

-- =================================================================
-- Admin RLS — categories, products, product_images
-- =================================================================
-- Admin needs to see inactive rows too (to manage them), hence a separate
-- "read all" policy rather than editing the existing "active only" one.

drop policy if exists "Admins can read all categories" on categories;
create policy "Admins can read all categories"
  on categories for select using (is_admin());

drop policy if exists "Admins can insert categories" on categories;
create policy "Admins can insert categories"
  on categories for insert with check (is_admin());

drop policy if exists "Admins can update categories" on categories;
create policy "Admins can update categories"
  on categories for update using (is_admin()) with check (is_admin());

-- No delete policy for categories: the brief asks for add/edit/activate-
-- deactivate only, not deletion. products.category_id already goes
-- ON DELETE SET NULL, so nothing would break if this were added later.

drop policy if exists "Admins can read all products" on products;
create policy "Admins can read all products"
  on products for select using (is_admin());

drop policy if exists "Admins can insert products" on products;
create policy "Admins can insert products"
  on products for insert with check (is_admin());

drop policy if exists "Admins can update products" on products;
create policy "Admins can update products"
  on products for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete products" on products;
create policy "Admins can delete products"
  on products for delete using (is_admin());

drop policy if exists "Admins can read all product images" on product_images;
create policy "Admins can read all product images"
  on product_images for select using (is_admin());

drop policy if exists "Admins can insert product images" on product_images;
create policy "Admins can insert product images"
  on product_images for insert with check (is_admin());

drop policy if exists "Admins can update product images" on product_images;
create policy "Admins can update product images"
  on product_images for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete product images" on product_images;
create policy "Admins can delete product images"
  on product_images for delete using (is_admin());

-- =================================================================
-- Admin RLS — orders, order_items (read-only at the RLS level)
-- =================================================================
-- IMPORTANT: there is deliberately NO update policy on `orders` for admins.
-- RLS can gate which ROWS are writable, not which COLUMNS — a bare
-- `update using (is_admin())` policy would let an admin PATCH
-- payment_status directly via PostgREST. Fulfillment status changes go
-- through admin_update_order_status() below instead, which only ever
-- touches `status` and `updated_at`. That function is the only write path
-- onto `orders` for the admin role.

drop policy if exists "Admins can read all orders" on orders;
create policy "Admins can read all orders"
  on orders for select using (is_admin());

drop policy if exists "Admins can read all order items" on order_items;
create policy "Admins can read all order items"
  on order_items for select using (is_admin());

-- =================================================================
-- admin_update_order_status() — the only way an admin changes an order.
-- =================================================================
-- Updates status only. payment_status, total, customer_* fields, etc. are
-- structurally unreachable through this function — it does not accept
-- them as parameters and does not touch them.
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

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status);
end;
$$;

revoke execute on function admin_update_order_status(uuid, text) from public;
grant execute on function admin_update_order_status(uuid, text) to authenticated;

-- =================================================================
-- admin_list_customers() — aggregates customers straight from orders.
-- =================================================================
-- No separate customers table, per the brief's own preference: order
-- snapshots (customer_name/email/phone) already carry everything needed
-- for order management. Never touches auth.users. A non-admin caller
-- simply gets zero rows back (the `is_admin()` gate short-circuits the
-- underlying query) rather than an error — no data ever leaks either way.
create or replace function admin_list_customers(p_search text default null, p_page integer default 0, p_page_size integer default 20)
returns table (
  customer_email text,
  customer_name  text,
  customer_phone text,
  orders_count   bigint,
  total_spent    numeric,
  last_order_at  timestamptz,
  total_count    bigint
)
language sql
security definer
stable
set search_path = public
as $$
  with grouped as (
    select
      o.customer_email,
      (array_agg(o.customer_name order by o.created_at desc))[1] as customer_name,
      (array_agg(o.customer_phone order by o.created_at desc))[1] as customer_phone,
      count(*) as orders_count,
      coalesce(sum(o.total) filter (where o.payment_status = 'paid'), 0) as total_spent,
      max(o.created_at) as last_order_at
    from orders o
    where is_admin()
      and (
        p_search is null or btrim(p_search) = ''
        or o.customer_email ilike '%' || p_search || '%'
        or o.customer_name ilike '%' || p_search || '%'
        or o.customer_phone ilike '%' || p_search || '%'
      )
    group by o.customer_email
  )
  select
    customer_email, customer_name, customer_phone, orders_count, total_spent, last_order_at,
    count(*) over ()::bigint as total_count
  from grouped
  order by last_order_at desc
  offset greatest(p_page, 0) * greatest(p_page_size, 1)
  limit greatest(p_page_size, 1);
$$;

revoke execute on function admin_list_customers(text, integer, integer) from public;
grant execute on function admin_list_customers(text, integer, integer) to authenticated;

-- =================================================================
-- admin_reorder_product_images() — atomic reorder.
-- =================================================================
-- product_images has a unique (product_id, sort_order) constraint (see
-- schema.sql), so a naive sequence of client-side updates can collide
-- mid-reorder (e.g. swapping two rows' positions). This does it in two
-- phases inside one transaction: push every targeted row out of the way,
-- then assign final sequential positions.
create or replace function admin_reorder_product_images(p_product_id uuid, p_image_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offset integer := 100000;
  v_id     uuid;
  v_index  integer := 0;
begin
  if not is_admin() then
    raise exception '%', jsonb_build_object('reason', 'not_authorized')::text;
  end if;

  update product_images
  set sort_order = sort_order + v_offset
  where product_id = p_product_id and id = any (p_image_ids);

  foreach v_id in array p_image_ids loop
    update product_images set sort_order = v_index where id = v_id and product_id = p_product_id;
    v_index := v_index + 1;
  end loop;
end;
$$;

revoke execute on function admin_reorder_product_images(uuid, uuid[]) from public;
grant execute on function admin_reorder_product_images(uuid, uuid[]) to authenticated;

-- =================================================================
-- admin_dashboard_stats() — every dashboard metric in one round trip.
-- =================================================================
create or replace function admin_dashboard_stats()
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select case when not is_admin() then '{}'::jsonb else
    jsonb_build_object(
      'total_orders', (select count(*) from orders),
      'pending_orders', (select count(*) from orders where payment_status = 'pending'),
      'paid_orders', (select count(*) from orders where payment_status = 'paid'),
      'total_revenue', (select coalesce(sum(total), 0) from orders where payment_status = 'paid'),
      'total_products', (select count(*) from products),
      'low_stock_products', (select count(*) from products where is_active = true and stock <= 5)
    )
  end;
$$;

revoke execute on function admin_dashboard_stats() from public;
grant execute on function admin_dashboard_stats() to authenticated;

-- =================================================================
-- Storage — product images
-- =================================================================
-- No Storage bucket exists yet anywhere in this project (images today are
-- plain URLs entered by hand) — this is the one place there is no
-- "existing architecture" to reuse; a bucket has to be created.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public can read product images" on storage.objects;
create policy "Public can read product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects for insert
  with check (bucket_id = 'product-images' and is_admin());

drop policy if exists "Admins can update product images in storage" on storage.objects;
create policy "Admins can update product images in storage"
  on storage.objects for update
  using (bucket_id = 'product-images' and is_admin());

drop policy if exists "Admins can delete product images from storage" on storage.objects;
create policy "Admins can delete product images from storage"
  on storage.objects for delete
  using (bucket_id = 'product-images' and is_admin());

-- =================================================================
-- End of Stage 7 migration
-- =================================================================
-- To make the first admin: run, in the SQL editor, after the user has
-- signed up normally through the storefront —
--   insert into admin_users (user_id) values ('<their auth.users.id>');
