import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import DataState from "../../components/ui/DataState";
import AdminOrdersTable from "../../components/admin/AdminOrdersTable";
import { useAdminOrders } from "../../hooks/useAdminOrders";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useLanguage } from "../../context/LanguageContext";
import { ADMIN_ORDERS_PAGE_SIZE } from "../../services/adminService";

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];

const selectClass =
  "rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm " +
  "text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none";

export default function AdminOrdersPage() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const paymentStatus = searchParams.get("payment") || "";
  const dateFrom = searchParams.get("from") || "";
  const dateTo = searchParams.get("to") || "";
  const sortBy = searchParams.get("sort") || "newest";
  const page = Number(searchParams.get("page") || 0);

  const [searchInput, setSearchInput] = useState(search);
  const debouncedSearch = useDebouncedValue(searchInput, 400);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === search) return;
    updateParam("search", trimmed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const filters = useMemo(
    () => ({ search, status: status || undefined, paymentStatus: paymentStatus || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, sortBy }),
    [search, status, paymentStatus, dateFrom, dateTo, sortBy]
  );
  const { orders, count, loading, error } = useAdminOrders(filters, page);

  const goToPage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next, { replace: true });
  };

  const totalPages = Math.max(1, Math.ceil(count / ADMIN_ORDERS_PAGE_SIZE));

  return (
    <div>
      <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.orders.title")}</h1>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <Input
          id="admin-orders-search"
          label={t("admin.orders.search")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          className="w-56"
        />

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.orders.statusFilter")}</span>
          <select value={status} onChange={(event) => updateParam("status", event.target.value)} className={selectClass}>
            <option value="">{t("admin.common.all")}</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`orderStatus.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.orders.paymentFilter")}</span>
          <select value={paymentStatus} onChange={(event) => updateParam("payment", event.target.value)} className={selectClass}>
            <option value="">{t("admin.common.all")}</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`paymentStatus.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <Input
          id="admin-orders-date-from"
          type="date"
          label={t("admin.orders.dateFrom")}
          value={dateFrom}
          onChange={(event) => updateParam("from", event.target.value)}
          className="w-40"
        />
        <Input
          id="admin-orders-date-to"
          type="date"
          label={t("admin.orders.dateTo")}
          value={dateTo}
          onChange={(event) => updateParam("to", event.target.value)}
          className="w-40"
        />

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.orders.sortBy")}</span>
          <select value={sortBy} onChange={(event) => updateParam("sort", event.target.value)} className={selectClass}>
            <option value="newest">{t("admin.orders.newest")}</option>
            <option value="oldest">{t("admin.orders.oldest")}</option>
          </select>
        </label>
      </div>

      <div className="mt-6">
        <DataState
          loading={loading}
          error={error}
          isEmpty={orders.length === 0}
          emptyTitle={t("admin.orders.emptyTitle")}
          emptyBody={t("admin.orders.emptyBody")}
        >
          <AdminOrdersTable orders={orders} />

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 0} onClick={() => goToPage(page - 1)}>
                {t("admin.common.previous")}
              </Button>
              <span className="text-sm text-[var(--color-ink-muted)]">
                {t("admin.common.pageOf").replace("{page}", page + 1).replace("{total}", totalPages)}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => goToPage(page + 1)}>
                {t("admin.common.next")}
              </Button>
            </div>
          )}
        </DataState>
      </div>
    </div>
  );
}
