import { useState } from "react";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import DataState from "../../components/ui/DataState";
import { useAdminCustomers } from "../../hooks/useAdminCustomers";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";
import { ADMIN_CUSTOMERS_PAGE_SIZE } from "../../services/adminService";

function formatDate(iso, lang) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

/** Aggregated straight from orders (no separate customers table) — see
 * admin_list_customers() in the migration and adminService.getAdminCustomers. */
export default function AdminCustomersPage() {
  const { t, lang } = useLanguage();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  const { customers, count, loading, error } = useAdminCustomers(search, page);

  const submitSearch = (event) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(0);
  };

  const totalPages = Math.max(1, Math.ceil(count / ADMIN_CUSTOMERS_PAGE_SIZE));

  return (
    <div>
      <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.customers.title")}</h1>

      <form onSubmit={submitSearch} className="mt-6 flex items-end gap-2">
        <Input
          id="admin-customers-search"
          label={t("admin.customers.search")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="outline" size="sm">
          {t("admin.common.search")}
        </Button>
      </form>

      <div className="mt-6">
        <DataState
          loading={loading}
          error={error}
          isEmpty={customers.length === 0}
          emptyTitle={t("admin.customers.emptyTitle")}
          emptyBody={t("admin.customers.emptyBody")}
        >
          <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] bg-[var(--color-surface)] sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-ink-muted)]">
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnName")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnEmail")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnPhone")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnOrders")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnSpent")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.customers.columnLastOrder")}</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.email} className="border-b border-[var(--color-border)] last:border-0">
                    <td className="px-4 py-3 text-[var(--color-ink)]">{customer.name}</td>
                    <td className="px-4 py-3 text-[var(--color-ink-muted)]">{customer.email}</td>
                    <td className="px-4 py-3 text-[var(--color-ink-muted)]">{customer.phone}</td>
                    <td className="px-4 py-3 text-[var(--color-ink)]">{customer.ordersCount}</td>
                    <td className="px-4 py-3 text-[var(--color-ink)]">{formatPrice(customer.totalSpent)}</td>
                    <td className="px-4 py-3 text-[var(--color-ink-muted)]">{formatDate(customer.lastOrderAt, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 sm:hidden">
            {customers.map((customer) => (
              <div key={customer.email} className="flex flex-col gap-1 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4">
                <p className="text-[var(--color-ink)]">{customer.name}</p>
                <p className="text-sm text-[var(--color-ink-muted)]">{customer.email}</p>
                <p className="text-sm text-[var(--color-ink-muted)]">{customer.phone}</p>
                <div className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-[var(--color-ink-muted)]">
                    {t("admin.customers.columnOrders")}: {customer.ordersCount}
                  </span>
                  <span className="text-[var(--color-ink)]">{formatPrice(customer.totalSpent)}</span>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 0} onClick={() => setPage((prev) => prev - 1)}>
                {t("admin.common.previous")}
              </Button>
              <span className="text-sm text-[var(--color-ink-muted)]">
                {t("admin.common.pageOf").replace("{page}", page + 1).replace("{total}", totalPages)}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((prev) => prev + 1)}>
                {t("admin.common.next")}
              </Button>
            </div>
          )}
        </DataState>
      </div>
    </div>
  );
}
