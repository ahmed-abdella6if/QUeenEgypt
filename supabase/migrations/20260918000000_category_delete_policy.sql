-- =============================================================
-- Queen Egypt — allow admins to delete categories
-- =============================================================
-- The original admin portal migration (20260905000000) deliberately left
-- categories without a delete policy — deactivate, don't delete, was the
-- brief at the time. A delete button is now an explicit requirement, and
-- it's safe to grant: products.category_id is `on delete set null` (see
-- schema.sql), so removing a category never cascades into deleting any
-- product — a product in it just becomes uncategorized.
-- =============================================================

drop policy if exists "Admins can delete categories" on categories;
create policy "Admins can delete categories" on categories for delete using (is_admin());
