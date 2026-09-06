-- =============================================================
-- Queen Egypt — Product set contents (e.g. "Queen Set 24 Pieces")
-- =============================================================
-- A multi-piece set (several genuinely different physical items — a pot,
-- an oven tray, a frying pan, a kanaka set, a kettle, coasters — bundled
-- and sold together at one price) is still just ONE product row: one
-- price, one stock count (how many boxed sets exist), same as any
-- single-price product today. What's different is presentation: the set's
-- composition needs to be shown to the customer as a clean list, not
-- buried in a paragraph.
--
-- product_set_items is exactly that list — one bilingual text line per
-- piece (e.g. "Stainless pot with lid (20-22-24-28)"), admin-managed per
-- product, ordered, purely descriptive (no price/stock of its own, same
-- non-transactional role product_colors already plays). A product with no
-- rows here just renders without a "Set Contents" section — nothing about
-- checkout, cart, or create_order() changes.
-- =============================================================

create table if not exists product_set_items (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products (id) on delete cascade,
  label_en    text not null,
  label_ar    text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint product_set_items_label_en_not_blank check (btrim(label_en) <> ''),
  constraint product_set_items_label_ar_not_blank check (btrim(label_ar) <> ''),
  constraint product_set_items_sort_order_non_negative check (sort_order >= 0)
);

create index if not exists idx_product_set_items_product_id on product_set_items (product_id);
create unique index if not exists uq_product_set_items_product_sort on product_set_items (product_id, sort_order);

-- RLS — same shape as product_sizes/product_colors: public read scoped to
-- the parent product being active, admin full read/write via is_admin().
alter table product_set_items enable row level security;

drop policy if exists "Public can read set items of active products" on product_set_items;
create policy "Public can read set items of active products"
  on product_set_items for select
  using (
    exists (select 1 from products where products.id = product_set_items.product_id and products.is_active = true)
  );

drop policy if exists "Admins can read all product set items" on product_set_items;
create policy "Admins can read all product set items" on product_set_items for select using (is_admin());

drop policy if exists "Admins can insert product set items" on product_set_items;
create policy "Admins can insert product set items" on product_set_items for insert with check (is_admin());

drop policy if exists "Admins can update product set items" on product_set_items;
create policy "Admins can update product set items" on product_set_items for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete product set items" on product_set_items;
create policy "Admins can delete product set items" on product_set_items for delete using (is_admin());
