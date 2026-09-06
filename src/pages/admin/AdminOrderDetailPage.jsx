import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CookingPot } from "lucide-react";
import LoadingState from "../../components/ui/LoadingState";
import EmptyState from "../../components/ui/EmptyState";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/orders/OrderStatusBadge";
import { useAdminOrder } from "../../hooks/useAdminOrders";
import { updateOrderStatus, markCodPaymentCollected, getOrderNotifications } from "../../services/adminService";
import { getOrderStatusHistory } from "../../services/orderService";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";
import { adminErrorKey } from "../../utils/adminErrors";

const NOTIFICATION_STATUS_TONE = { pending: "neutral", sent: "primary", failed: "danger" };

// Mirrors the transition table enforced in admin_update_order_status() —
// this is purely so the dropdown only ever offers a legal next state
// (better UX, catches a mistake before it round-trips to the server); the
// database is what actually enforces it regardless of what this shows.
// pending/confirmed/processing/shipped/delivered is a strict forward
// chain; cancelled is reachable from any non-terminal state; delivered and
// cancelled are terminal (empty array — no outgoing transition at all).
const NEXT_STATUSES = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

function formatDate(iso, lang) {
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const { t, lang, localizedPath } = useLanguage();
  const [reloadToken, setReloadToken] = useState(0);
  const { order, loading, notFound } = useAdminOrder(orderId, reloadToken);

  const [updating, setUpdating] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [markPaidError, setMarkPaidError] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!order?.id) return undefined;
    let cancelled = false;

    getOrderNotifications(order.id).then(({ data }) => {
      if (!cancelled) setNotifications(data ?? []);
    });
    getOrderStatusHistory(order.id).then(({ data }) => {
      if (!cancelled) setHistory(data ?? []);
    });

    return () => {
      cancelled = true;
    };
  }, [order?.id, reloadToken]);

  const handleStatusChange = async (event) => {
    const nextStatus = event.target.value;
    setUpdating(true);
    setStatusError(null);

    const { error } = await updateOrderStatus(order.id, nextStatus);

    setUpdating(false);
    if (error) {
      setStatusError(error);
      return;
    }
    setReloadToken((token) => token + 1);
  };

  const handleMarkPaid = async () => {
    setMarkingPaid(true);
    setMarkPaidError(null);

    const { error } = await markCodPaymentCollected(order.id);

    setMarkingPaid(false);
    if (error) {
      setMarkPaidError(error);
      return;
    }
    setReloadToken((token) => token + 1);
  };

  if (loading) return <LoadingState count={1} />;

  if (notFound) {
    return (
      <EmptyState
        title={t("admin.orderDetail.notFoundTitle")}
        body={t("admin.orderDetail.notFoundBody")}
        action={
          <Button as={Link} to={localizedPath("/admin/orders")} variant="outline">
            {t("admin.orderDetail.backToOrders")}
          </Button>
        }
      />
    );
  }

  const address = order.shippingAddress ?? {};
  const nextStatuses = NEXT_STATUSES[order.status] ?? [];

  return (
    <div>
      <Link
        to={localizedPath("/admin/orders")}
        className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
      >
        &larr; {t("admin.orderDetail.backToOrders")}
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {t("admin.orderDetail.placedOn").replace("{date}", formatDate(order.createdAt, lang))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="flex flex-col gap-8 lg:col-span-2">
          <section>
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.items")}</h2>
            <div className="mt-3 divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5">
              {order.items.map((item) => {
                const name = lang === "ar" ? item.name_ar : item.name_en;
                const variantLabel = [item.sizeLabel, item.colorLabel].filter(Boolean).join(" · ");
                const setSelectionsLabel = (item.setSelections ?? [])
                  .map((selection) => `${lang === "ar" ? selection.itemLabel_ar : selection.itemLabel_en}: ${selection.optionLabel}`)
                  .join(" · ");
                return (
                  <div key={item.id} className="flex items-center gap-4 py-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                      {item.image ? (
                        <img src={item.image} alt={name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <CookingPot className="h-6 w-6 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[var(--color-ink)]">{name}</p>
                      {variantLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{variantLabel}</p>}
                      {setSelectionsLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{setSelectionsLabel}</p>}
                      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                        {item.quantity} × {formatPrice(item.unitPrice)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm text-[var(--color-ink)]">{formatPrice(item.subtotal)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.customer")}</h2>
            <dl className="mt-3 flex flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5">
              {[
                [t("orderDetail.name"), order.customerName],
                ...(order.customerEmail ? [[t("orderDetail.email"), order.customerEmail]] : []),
                [t("orderDetail.phone"), order.customerPhone],
                [t("orderDetail.address"), address.address],
                [t("orderDetail.city"), address.city],
                ...(address.notes ? [[t("orderDetail.notes"), address.notes]] : []),
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-6 py-3 text-sm">
                  <dt className="shrink-0 text-[var(--color-ink-muted)]">{label}</dt>
                  <dd className="text-end text-[var(--color-ink)]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.notifications")}</h2>
            {notifications.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--color-ink-muted)]">{t("admin.orderDetail.notificationsEmpty")}</p>
            ) : (
              <div className="mt-3 divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5">
                {notifications.map((notification) => (
                  <div key={notification.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate text-[var(--color-ink)]">{notification.subject}</p>
                      <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                        {formatDate(notification.created_at, lang)} · {notification.recipient_email}
                      </p>
                    </div>
                    <Badge tone={NOTIFICATION_STATUS_TONE[notification.status] ?? "neutral"}>
                      {t(`admin.orderDetail.notificationStatus.${notification.status}`)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--color-ink-muted)]">{t("admin.orderDetail.notificationsNote")}</p>
          </section>

          <section>
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.timeline")}</h2>
            <div className="mt-3 flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5">
              {history.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-[var(--color-ink)]">{t(`orderStatus.${entry.status}`)}</span>
                  <span className="text-[var(--color-ink-muted)]">{formatDate(entry.created_at, lang)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("checkout.orderSummary")}</h2>
            <div className="mt-4 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-ink-muted)]">{t("orderDetail.subtotal")}</span>
                <span className="text-[var(--color-ink)]">{formatPrice(order.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-ink-muted)]">{t("orderDetail.shipping")}</span>
                <span className="text-[var(--color-ink)]">
                  {order.shippingFee > 0 ? formatPrice(order.shippingFee) : t("checkout.freeShipping")}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-base">
                <span className="text-[var(--color-ink)]">{t("orderDetail.total")}</span>
                <span className="text-[var(--color-ink)]">{formatPrice(order.total)}</span>
              </div>
            </div>
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.payment")}</h2>
            <dl className="mt-3 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--color-ink-muted)]">{t("admin.orderDetail.paymentMethod")}</dt>
                <dd className="text-[var(--color-ink)]">{t("checkout.paymentMethodCod")}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--color-ink-muted)]">{t("orderDetail.paymentStatus")}</dt>
                <dd>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </dd>
              </div>
            </dl>

            {order.paymentStatus === "paid" ? (
              <p className="mt-3 text-xs text-[var(--color-ink-muted)]">{t("admin.orderDetail.paymentCollectedNote")}</p>
            ) : order.status === "cancelled" ? (
              <p className="mt-3 text-xs text-[var(--color-ink-muted)]">{t("admin.orderDetail.paymentCancelledNote")}</p>
            ) : (
              <>
                <Button size="sm" onClick={handleMarkPaid} disabled={markingPaid} className="mt-4">
                  {markingPaid ? t("admin.common.saving") : t("admin.orderDetail.markAsPaid")}
                </Button>
                <p className="mt-2 text-xs text-[var(--color-ink-muted)]">{t("admin.orderDetail.paymentPendingNote")}</p>
                {markPaidError && (
                  <p className="mt-2 text-sm text-[var(--color-error)]">{t(adminErrorKey(markPaidError.code))}</p>
                )}
              </>
            )}
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.orderDetail.fulfillment")}</h2>
            <label className="mt-3 flex flex-col gap-1.5" htmlFor="admin-order-status">
              <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("orderDetail.status")}</span>
              <select
                id="admin-order-status"
                value={order.status}
                onChange={handleStatusChange}
                disabled={updating || nextStatuses.length === 0}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5
                  text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none disabled:opacity-60"
              >
                <option value={order.status}>{t(`orderStatus.${order.status}`)}</option>
                {nextStatuses.map((value) => (
                  <option key={value} value={value}>
                    {t(`orderStatus.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            {nextStatuses.length === 0 && (
              <p className="mt-2 text-xs text-[var(--color-ink-muted)]">{t("admin.orderDetail.statusTerminalNote")}</p>
            )}
            {statusError && <p className="mt-2 text-sm text-[var(--color-error)]">{t(adminErrorKey(statusError.code))}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
