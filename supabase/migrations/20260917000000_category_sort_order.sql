-- =============================================================
-- Queen Egypt — Admin-controlled category display order
-- =============================================================
-- Categories have always displayed in created_at order (see
-- categoryService.getActiveCategories()) — fine until the admin actually
-- needs a specific order (nav, homepage, shop tabs) that doesn't match
-- creation order. Adds sort_order, same pattern as product_sizes/
-- product_colors/product_set_items: an admin-managed integer, backfilled
-- from today's created_at order so nothing visibly jumps the moment this
-- ships, with a unique index so the DB itself rejects two categories ever
-- landing on the same position.
-- =============================================================

alter table categories add column if not exists sort_order integer not null default 0;

-- One-time backfill: only meaningful if every row is still at the column's
-- default of 0 (i.e. this has never been set before) — safe to run again
-- on a fresh db push without disturbing a real admin-chosen order.
do $$
begin
  if not exists (select 1 from categories where sort_order <> 0) then
    update categories c
    set sort_order = ranked.rn - 1
    from (
      select id, row_number() over (order by created_at) as rn from categories
    ) ranked
    where ranked.id = c.id;
  end if;
end $$;

alter table categories add constraint categories_sort_order_non_negative check (sort_order >= 0);
create unique index if not exists uq_categories_sort_order on categories (sort_order);
