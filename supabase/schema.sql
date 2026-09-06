-- =============================================================
-- Queen Egypt — Stage 1 Database Foundation
-- =============================================================
-- Run this once against a fresh Supabase project (SQL Editor or CLI).
-- Scope: catalog foundation only — categories, products, product_images.
-- Explicitly NOT included yet: orders, payments, customers, auth,
-- admin roles. Those arrive in later stages, alongside proper RLS
-- policies for authenticated/admin access.
-- =============================================================

-- Required for gen_random_uuid()
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------
-- Helper: keep updated_at current on every row update
-- ---------------------------------------------------------------
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =================================================================
-- categories
-- =================================================================
create table if not exists categories (
  id          uuid primary key default gen_random_uuid(),
  name_en     text not null,
  name_ar     text not null,
  slug        text not null unique,
  image       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint categories_name_en_not_blank check (btrim(name_en) <> ''),
  constraint categories_name_ar_not_blank check (btrim(name_ar) <> '')
);

create index if not exists idx_categories_is_active on categories (is_active);
create index if not exists idx_categories_slug on categories (slug);

drop trigger if exists trg_categories_updated_at on categories;
create trigger trg_categories_updated_at
  before update on categories
  for each row
  execute function set_updated_at();

-- =================================================================
-- products
-- =================================================================
create table if not exists products (
  id              uuid primary key default gen_random_uuid(),
  category_id     uuid references categories (id) on delete set null,
  name_en         text not null,
  name_ar         text not null,
  description_en  text,
  description_ar  text,
  slug            text not null unique,
  sku             text unique,
  price           numeric(10, 2) not null,
  sale_price      numeric(10, 2),
  stock           integer not null default 0,
  is_active       boolean not null default true,
  is_featured     boolean not null default false,
  is_new          boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint products_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint products_name_en_not_blank check (btrim(name_en) <> ''),
  constraint products_name_ar_not_blank check (btrim(name_ar) <> ''),
  constraint products_price_positive check (price >= 0),
  constraint products_sale_price_valid check (sale_price is null or (sale_price >= 0 and sale_price <= price)),
  constraint products_stock_non_negative check (stock >= 0)
);

create index if not exists idx_products_category_id on products (category_id);
create index if not exists idx_products_is_active on products (is_active);
create index if not exists idx_products_is_featured on products (is_featured);
create index if not exists idx_products_is_new on products (is_new);
create index if not exists idx_products_slug on products (slug);

drop trigger if exists trg_products_updated_at on products;
create trigger trg_products_updated_at
  before update on products
  for each row
  execute function set_updated_at();

-- =================================================================
-- product_images
-- =================================================================
create table if not exists product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products (id) on delete cascade,
  image_url   text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint product_images_sort_order_non_negative check (sort_order >= 0)
);

create index if not exists idx_product_images_product_id on product_images (product_id);
create unique index if not exists uq_product_images_product_sort
  on product_images (product_id, sort_order);

-- =================================================================
-- Row Level Security
-- =================================================================
-- Enabled now so the tables are never publicly writable by default.
-- Stage 1 only adds public READ access to active catalog rows —
-- enough for a storefront to browse products without authentication.
-- Insert/update/delete policies for admins, and any customer-specific
-- policies, are added in later stages once auth/roles exist.

alter table categories enable row level security;
alter table products enable row level security;
alter table product_images enable row level security;

drop policy if exists "Public can read active categories" on categories;
create policy "Public can read active categories"
  on categories
  for select
  using (is_active = true);

drop policy if exists "Public can read active products" on products;
create policy "Public can read active products"
  on products
  for select
  using (is_active = true);

drop policy if exists "Public can read images of active products" on product_images;
create policy "Public can read images of active products"
  on product_images
  for select
  using (
    exists (
      select 1 from products
      where products.id = product_images.product_id
      and products.is_active = true
    )
  );

-- =================================================================
-- End of Stage 1 schema
-- =================================================================
