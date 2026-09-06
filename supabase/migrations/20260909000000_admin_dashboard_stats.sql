-- =============================================================
-- Queen Egypt — Stage 8: Admin dashboard statistics
-- =============================================================
-- Why this migration exists: the Stage 8 admin dashboard needs a full
-- breakdown of order counts by status, product stock health, and a
-- COD-aware sales overview (today / 7 days / 30 days). Computing any of
-- this in the browser would mean fetching every order/product just to
-- count them client-side — exactly what the brief says to avoid. The
-- existing admin_dashboard_stats() (20260905000000_admin_portal.sql)
-- already does this in one security-definer round trip; this migration
-- only widens its return shape. No table/policy changes — same
-- is_admin()-gated, security definer, stable function, same name and
-- signature (safe to `create or replace`), same grant to `authenticated`
-- only. schema.sql and every other prior migration are untouched.
-- =============================================================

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
      'orders_pending', (select count(*) from orders where status = 'pending'),
      'orders_confirmed', (select count(*) from orders where status = 'confirmed'),
      'orders_processing', (select count(*) from orders where status = 'processing'),
      'orders_shipped', (select count(*) from orders where status = 'shipped'),
      'orders_delivered', (select count(*) from orders where status = 'delivered'),
      'orders_cancelled', (select count(*) from orders where status = 'cancelled'),

      'total_products', (select count(*) from products),
      'active_products', (select count(*) from products where is_active = true),
      'low_stock_products', (select count(*) from products where is_active = true and stock > 0 and stock <= 5),
      'out_of_stock_products', (select count(*) from products where is_active = true and stock <= 0),

      -- COD store: an order is only real revenue once payment_status is
      -- 'paid' (admin_mark_cod_payment_collected) — a created/pending
      -- order is not counted as a sale.
      'total_sales', (select coalesce(sum(total), 0) from orders where payment_status = 'paid'),
      'sales_today', (
        select coalesce(sum(total), 0) from orders
        where payment_status = 'paid' and created_at >= date_trunc('day', now())
      ),
      'sales_7d', (
        select coalesce(sum(total), 0) from orders
        where payment_status = 'paid' and created_at >= now() - interval '7 days'
      ),
      'sales_30d', (
        select coalesce(sum(total), 0) from orders
        where payment_status = 'paid' and created_at >= now() - interval '30 days'
      )
    )
  end;
$$;

revoke execute on function admin_dashboard_stats() from public;
grant execute on function admin_dashboard_stats() to authenticated;
