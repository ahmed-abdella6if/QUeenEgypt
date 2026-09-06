-- =============================================================
-- Queen Egypt — Product variants: sizes and colors
-- =============================================================
-- Adds two new tables. schema.sql and every prior migration are
-- untouched — this only adds alongside what already exists, following
-- the same pattern as every earlier stage.
--
-- product_sizes — a product can optionally offer multiple sizes (the set
-- differs per product, so this is admin-managed per product, not a fixed
-- global list). Each size carries its OWN price/sale_price/stock — when a
-- product has sizes, the size the customer picks is what determines price
-- and stock, not the product row's own price/stock columns (those stay in
-- place for products that never get sizes — a plain single-price product
-- keeps working exactly as it does today).
--
-- product_colors — a product can optionally offer multiple colors. A
-- color is purely a display concept (its own photos) — no separate price
-- or stock. It does NOT gate checkout or availability on its own.
--
-- product_images gets an optional color_id: a color's photos live in the
-- exact same table, storage bucket, and admin upload/reorder/delete path
-- as the product's general gallery — just scoped to one color instead of
-- the whole product — rather than inventing a parallel image system.
--
-- Scope note: this migration and the admin UI it supports let an admin
-- define sizes/colors. Checkout/cart/create_order() are NOT touched here
-- — wiring the customer-facing selection (and what an order actually
-- records) is separate, deliberately deferred work.
-- =============================================================

-- =================================================================
-- product_sizes
-- =================================================================
create table if not exists product_sizes (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products (id) on delete cascade,
  label       text not null,
  price       numeric(10, 2) not null,
  sale_price  numeric(10, 2),
  stock       integer not null default 0,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint product_sizes_label_not_blank check (btrim(label) <> ''),
  constraint product_sizes_price_non_negative check (price >= 0),
  constraint product_sizes_sale_price_valid check (sale_price is null or (sale_price >= 0 and sale_price <= price)),
  constraint product_sizes_stock_non_negative check (stock >= 0),
  constraint product_sizes_sort_order_non_negative check (sort_order >= 0)
);

create index if not exists idx_product_sizes_product_id on product_sizes (product_id);
create unique index if not exists uq_product_sizes_product_sort on product_sizes (product_id, sort_order);

drop trigger if exists set_product_sizes_updated_at on product_sizes;
create trigger set_product_sizes_updated_at
  before update on product_sizes
  for each row execute function set_updated_at();

-- =================================================================
-- product_colors
-- =================================================================
create table if not exists product_colors (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products (id) on delete cascade,
  label       text not null,
  swatch_hex  text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint product_colors_label_not_blank check (btrim(label) <> ''),
  constraint product_colors_swatch_hex_format check (swatch_hex is null or swatch_hex ~* '^#[0-9a-f]{6}$'),
  constraint product_colors_sort_order_non_negative check (sort_order >= 0)
);

create index if not exists idx_product_colors_product_id on product_colors (product_id);
create unique index if not exists uq_product_colors_product_sort on product_colors (product_id, sort_order);

-- =================================================================
-- product_images — add the optional color scope
-- =================================================================
alter table product_images add column if not exists color_id uuid references product_colors (id) on delete cascade;

-- The old (product_id, sort_order) unique index doesn't work once a
-- product can have several independent image lists (the general gallery
-- plus one per color) — two different lists are allowed to reuse the same
-- sort_order numbers, but positions must stay unique WITHIN each list.
-- Postgres unique indexes already treat every NULL as distinct, so a
-- plain (product_id, color_id, sort_order) index wouldn't actually
-- enforce uniqueness among the general-gallery rows (color_id is null on
-- all of them) — hence two partial indexes instead of one.
drop index if exists uq_product_images_product_sort;

create unique index if not exists uq_product_images_general_sort
  on product_images (product_id, sort_order)
  where color_id is null;

create unique index if not exists uq_product_images_color_sort
  on product_images (product_id, color_id, sort_order)
  where color_id is not null;

create index if not exists idx_product_images_color_id on product_images (color_id) where color_id is not null;

-- =================================================================
-- RLS — same shape as product_images: public read scoped to the parent
-- product being active, admin full read/write via is_admin().
-- =================================================================
alter table product_sizes enable row level security;
alter table product_colors enable row level security;

drop policy if exists "Public can read sizes of active products" on product_sizes;
create policy "Public can read sizes of active products"
  on product_sizes for select
  using (
    exists (select 1 from products where products.id = product_sizes.product_id and products.is_active = true)
  );

drop policy if exists "Admins can read all product sizes" on product_sizes;
create policy "Admins can read all product sizes" on product_sizes for select using (is_admin());

drop policy if exists "Admins can insert product sizes" on product_sizes;
create policy "Admins can insert product sizes" on product_sizes for insert with check (is_admin());

drop policy if exists "Admins can update product sizes" on product_sizes;
create policy "Admins can update product sizes" on product_sizes for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete product sizes" on product_sizes;
create policy "Admins can delete product sizes" on product_sizes for delete using (is_admin());

drop policy if exists "Public can read colors of active products" on product_colors;
create policy "Public can read colors of active products"
  on product_colors for select
  using (
    exists (select 1 from products where products.id = product_colors.product_id and products.is_active = true)
  );

drop policy if exists "Admins can read all product colors" on product_colors;
create policy "Admins can read all product colors" on product_colors for select using (is_admin());

drop policy if exists "Admins can insert product colors" on product_colors;
create policy "Admins can insert product colors" on product_colors for insert with check (is_admin());

drop policy if exists "Admins can update product colors" on product_colors;
create policy "Admins can update product colors" on product_colors for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete product colors" on product_colors;
create policy "Admins can delete product colors" on product_colors for delete using (is_admin());

-- =================================================================
-- admin_reorder_product_images() — add an optional color scope.
-- =================================================================
-- A genuine signature change (new parameter), not just a body edit — drop
-- the old 2-arg version first so there is only ever one version of this
-- function, matching how this project has always handled signature
-- changes (see create_order()'s p_lang addition).
drop function if exists admin_reorder_product_images(uuid, uuid[]);

create or replace function admin_reorder_product_images(p_product_id uuid, p_image_ids uuid[], p_color_id uuid default null)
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
  where product_id = p_product_id and id = any (p_image_ids)
    and ((p_color_id is null and color_id is null) or color_id = p_color_id);

  foreach v_id in array p_image_ids loop
    update product_images set sort_order = v_index where id = v_id and product_id = p_product_id
      and ((p_color_id is null and color_id is null) or color_id = p_color_id);
    v_index := v_index + 1;
  end loop;
end;
$$;

revoke execute on function admin_reorder_product_images(uuid, uuid[], uuid) from public;
grant execute on function admin_reorder_product_images(uuid, uuid[], uuid) to authenticated;
