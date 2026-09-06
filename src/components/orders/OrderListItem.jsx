import { Link } from "react-router-dom";
import { OrderStatusBadge, PaymentStatusBadge } from "./OrderStatusBadge";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";

function formatDate(iso, lang) {
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function OrderListItem({ order }) {
  const { t, lang, localizedPath } = useLanguage();

  return (
    <Link
      to={localizedPath(`/account/orders/${order.id}`)}
      className="flex flex-col gap-4 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5
        transition-colors duration-200 ease-[var(--ease-standard)] hover:bg-[var(--color-surface-muted)]
        sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="text-[var(--color-ink)]">{order.orderNumber}</p>
        <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
          {t("ordersPage.placedOn").replace("{date}", formatDate(order.createdAt, lang))}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={order.paymentStatus} />
      </div>

      <div className="text-start sm:text-end">
        <p className="text-xs text-[var(--color-ink-muted)]">{t("ordersPage.total")}</p>
        <p className="text-[var(--color-ink)]">{formatPrice(order.total)}</p>
      </div>
    </Link>
  );
}
