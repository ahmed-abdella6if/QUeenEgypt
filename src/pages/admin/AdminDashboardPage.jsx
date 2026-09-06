import { Link } from "react-router-dom";
import EmptyState from "../../components/ui/EmptyState";
import Badge from "../../components/ui/Badge";
import StatCard from "../../components/admin/StatCard";
import AdminOrdersTable from "../../components/admin/AdminOrdersTable";
import { useAdminDashboard } from "../../hooks/useAdminDashboard";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";

function SkeletonGrid({ count }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="h-24 animate-pulse rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]" />
      ))}
    </div>
  );
}

/** Real database counts (admin_dashboard_stats(), one round trip) plus the
 * 5 newest orders and the worst-stocked active products — never fake
 * statistics and never a fetch of every order/product just to summarize
 * them. See useAdminDashboard. */
export default function AdminDashboardPage() {
  const { t, lang, localizedPath } = useLanguage();
  const { stats, recentOrders, lowStockProducts, loading, error } = useAdminDashboard();

  if (error) {
    return (
      <div>
        <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.dashboard.title")}</h1>
        <div className="mt-6">
          <EmptyState
            title={t(error.code === "not_configured" ? "errors.notConfiguredTitle" : "errors.fetchFailedTitle")}
            body={t(error.code === "not_configured" ? "errors.notConfiguredBody" : "errors.fetchFailedBody")}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.dashboard.title")}</h1>

      <section className="mt-8">
        <h2 className="text-lg text-[var(--color-ink)]">{t("admin.dashboard.sectionOrders")}</h2>
        {loading ? (
          <div className="mt-3">
            <SkeletonGrid count={7} />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("admin.dashboard.totalOrders")} value={stats.totalOrders} />
            <StatCard label={t("orderStatus.pending")} value={stats.ordersPending} />
            <StatCard label={t("orderStatus.confirmed")} value={stats.ordersConfirmed} />
            <StatCard label={t("orderStatus.processing")} value={stats.ordersProcessing} />
            <StatCard label={t("orderStatus.shipped")} value={stats.ordersShipped} />
            <StatCard label={t("orderStatus.delivered")} value={stats.ordersDelivered} />
            <StatCard label={t("orderStatus.cancelled")} value={stats.ordersCancelled} tone="danger" />
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg text-[var(--color-ink)]">{t("admin.dashboard.sectionProducts")}</h2>
        {loading ? (
          <div className="mt-3">
            <SkeletonGrid count={4} />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("admin.dashboard.totalProducts")} value={stats.totalProducts} />
            <StatCard label={t("admin.dashboard.activeProducts")} value={stats.activeProducts} />
            <StatCard label={t("admin.dashboard.lowStockProducts")} value={stats.lowStockProducts} tone="accent" />
            <StatCard label={t("admin.dashboard.outOfStockProducts")} value={stats.outOfStockProducts} tone="danger" />
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg text-[var(--color-ink)]">{t("admin.dashboard.sectionSales")}</h2>
        {loading ? (
          <div className="mt-3">
            <SkeletonGrid count={4} />
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label={t("admin.dashboard.totalSales")} value={formatPrice(stats.totalSales)} />
              <StatCard label={t("admin.dashboard.salesToday")} value={formatPrice(stats.salesToday)} />
              <StatCard label={t("admin.dashboard.sales7d")} value={formatPrice(stats.sales7d)} />
              <StatCard label={t("admin.dashboard.sales30d")} value={formatPrice(stats.sales30d)} />
            </div>
            <p className="mt-3 text-xs text-[var(--color-ink-muted)]">{t("admin.dashboard.salesNote")}</p>
          </>
        )}
      </section>

      <section className="mt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg text-[var(--color-ink)]">{t("admin.dashboard.recentOrders")}</h2>
          <Link to={localizedPath("/admin/orders")} className="text-sm text-[var(--color-ink)] underline-offset-2 hover:underline">
            {t("admin.dashboard.viewAllOrders")}
          </Link>
        </div>
        <div className="mt-3">
          {loading ? (
            <SkeletonGrid count={4} />
          ) : recentOrders.length === 0 ? (
            <EmptyState title={t("admin.dashboard.noRecentOrders")} />
          ) : (
            <AdminOrdersTable orders={recentOrders} />
          )}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg text-[var(--color-ink)]">{t("admin.dashboard.lowStockSection")}</h2>
          <Link to={localizedPath("/admin/products")} className="text-sm text-[var(--color-ink)] underline-offset-2 hover:underline">
            {t("admin.dashboard.viewAllProducts")}
          </Link>
        </div>
        <div className="mt-3">
          {loading ? (
            <SkeletonGrid count={4} />
          ) : lowStockProducts.length === 0 ? (
            <EmptyState title={t("admin.dashboard.noLowStock")} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] bg-[var(--color-surface)] sm:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-[var(--color-ink-muted)]">
                      <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnProduct")}</th>
                      <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnCategory")}</th>
                      <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnStock")}</th>
                      <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnStatus")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockProducts.map((product) => (
                      <tr key={product.id} className="border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-surface-muted)]">
                        <td className="px-4 py-3">
                          <Link
                            to={localizedPath(`/admin/products/${product.id}/edit`)}
                            className="text-[var(--color-ink)] underline-offset-2 hover:underline"
                          >
                            {lang === "ar" ? product.name_ar : product.name_en}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-ink-muted)]">
                          {product.category ? (lang === "ar" ? product.category.name_ar : product.category.name_en) : "—"}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-ink)]">{product.stock}</td>
                        <td className="px-4 py-3">
                          <Badge tone={product.stock <= 0 ? "danger" : "accent"}>
                            {t(product.stock <= 0 ? "admin.products.outOfStock" : "admin.products.lowStock")}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 sm:hidden">
                {lowStockProducts.map((product) => (
                  <Link
                    key={product.id}
                    to={localizedPath(`/admin/products/${product.id}/edit`)}
                    className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--color-ink)]">{lang === "ar" ? product.name_ar : product.name_en}</span>
                      <Badge tone={product.stock <= 0 ? "danger" : "accent"}>
                        {t(product.stock <= 0 ? "admin.products.outOfStock" : "admin.products.lowStock")}
                      </Badge>
                    </div>
                    <span className="text-sm text-[var(--color-ink-muted)]">
                      {product.category ? (lang === "ar" ? product.category.name_ar : product.category.name_en) : "—"} ·{" "}
                      {t("admin.products.columnStock")}: {product.stock}
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
