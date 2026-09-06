import { Link } from "react-router-dom";
import { OrderStatusBadge, PaymentStatusBadge } from "../orders/OrderStatusBadge";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";

function formatDate(iso, lang) {
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

/** Desktop table + mobile card list for a list of admin orders — shared by
 * AdminOrdersPage (full list, with filters/pagination around it) and the
 * Dashboard's Recent Orders section, so order-row rendering exists once. */
export default function AdminOrdersTable({ orders }) {
  const { t, lang, localizedPath } = useLanguage();

  return (
    <>
      <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] bg-[var(--color-surface)] sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] text-[var(--color-ink-muted)]">
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnOrder")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnCustomer")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnDate")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnTotal")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnPayment")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("admin.orders.columnStatus")}</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-surface-muted)]">
                <td className="px-4 py-3">
                  <Link to={localizedPath(`/admin/orders/${order.id}`)} className="text-[var(--color-ink)] underline-offset-2 hover:underline">
                    {order.orderNumber}
                  </Link>
                </td>
                <td className="px-4 py-3 text-[var(--color-ink)]">{order.customerName}</td>
                <td className="px-4 py-3 text-[var(--color-ink-muted)]">{formatDate(order.createdAt, lang)}</td>
                <td className="px-4 py-3 text-[var(--color-ink)]">{formatPrice(order.total)}</td>
                <td className="px-4 py-3">
                  <PaymentStatusBadge status={order.paymentStatus} />
                </td>
                <td className="px-4 py-3">
                  <OrderStatusBadge status={order.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 sm:hidden">
        {orders.map((order) => (
          <Link
            key={order.id}
            to={localizedPath(`/admin/orders/${order.id}`)}
            className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-[var(--color-ink)]">{order.orderNumber}</span>
              <span className="text-sm text-[var(--color-ink)]">{formatPrice(order.total)}</span>
            </div>
            <span className="text-sm text-[var(--color-ink-muted)]">
              {order.customerName} · {formatDate(order.createdAt, lang)}
            </span>
            <div className="flex items-center gap-2">
              <PaymentStatusBadge status={order.paymentStatus} />
              <OrderStatusBadge status={order.status} />
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
