import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CookingPot } from "lucide-react";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import LoadingState from "../components/ui/LoadingState";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import { OrderStatusBadge, PaymentStatusBadge } from "../components/orders/OrderStatusBadge";
import { useOrder } from "../hooks/useOrders";
import { cancelOrder, getOrderStatusHistory } from "../services/orderService";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { formatPrice } from "../utils/money";
import { checkoutErrorKey } from "../utils/checkoutErrors";

// Matches cancel_own_order()'s own rule exactly — shown here purely to
// decide whether to render the button at all; the database is what
// actually enforces it regardless of what the button does.
const CANCELLABLE_STATUSES = new Set(["pending", "confirmed"]);

function formatDate(iso, lang) {
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const { t, lang, localizedPath } = useLanguage();
  const [reloadToken, setReloadToken] = useState(0);
  // RLS on orders/order_items means this can only ever resolve an order the
  // signed-in customer owns — a stranger's order id here looks identical to
  // one that doesn't exist at all (see useOrders.js's `notFound`).
  const { order, loading, notFound } = useOrder(orderId, reloadToken);

  useSeo({
    title: order ? `${t("orderDetail.title").replace("{orderNumber}", order.orderNumber)} | ${t("brand.name")}` : t("brand.name"),
    noindex: true,
  });

  const [history, setHistory] = useState([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  useEffect(() => {
    if (!order?.id) return undefined;
    let cancelled = false;

    getOrderStatusHistory(order.id).then(({ data }) => {
      if (!cancelled) setHistory(data ?? []);
    });

    return () => {
      cancelled = true;
    };
  }, [order?.id, reloadToken]);

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError(null);

    const { error } = await cancelOrder(order.id);

    setCancelling(false);
    if (error) {
      setCancelError(error);
      return;
    }
    setConfirmOpen(false);
    setReloadToken((token) => token + 1);
  };

  if (loading) {
    return (
      <Container className="py-16">
        <LoadingState count={1} />
      </Container>
    );
  }

  if (notFound) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("orderDetail.notFoundTitle")}
          body={t("orderDetail.notFoundBody")}
          action={
            <Button as={Link} to={localizedPath("/account/orders")} variant="outline">
              {t("orderDetail.backToOrders")}
            </Button>
          }
        />
      </Container>
    );
  }

  const address = order.shippingAddress ?? {};
  const canCancel = CANCELLABLE_STATUSES.has(order.status);

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <Link to={localizedPath("/account/orders")} className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
          &larr; {t("orderDetail.backToOrders")}
        </Link>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">
              {t("orderDetail.title").replace("{orderNumber}", order.orderNumber)}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              {t("orderDetail.placedOn").replace("{date}", formatDate(order.createdAt, lang))}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-16">
          <div className="lg:col-span-2">
            <h2 className="text-lg text-[var(--color-ink)]">{t("orderDetail.items")}</h2>
            <div className="mt-4 divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5">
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

            <h2 className="mt-10 text-lg text-[var(--color-ink)]">{t("orderDetail.shippingInfo")}</h2>
            <dl className="mt-4 flex flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5">
              {[
                [t("orderDetail.name"), order.customerName],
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

            <h2 className="mt-10 text-lg text-[var(--color-ink)]">{t("orderDetail.timeline")}</h2>
            <div className="mt-4 flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5">
              {history.map((entry, index) => {
                const isCurrent = index === history.length - 1;
                return (
                  <div key={entry.id} className="flex items-center gap-3 text-sm">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${isCurrent ? "bg-[var(--color-primary)]" : "bg-[var(--color-border-strong)]"}`}
                      aria-hidden="true"
                    />
                    <span className={`flex-1 ${isCurrent ? "font-medium text-[var(--color-ink)]" : "text-[var(--color-ink-muted)]"}`}>
                      {t(`orderStatus.${entry.status}`)}
                    </span>
                    <span className="text-[var(--color-ink-muted)]">{formatDate(entry.created_at, lang)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex h-fit flex-col gap-6 lg:col-span-1">
            <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
              <h2 className="text-lg text-[var(--color-ink)]">{t("checkout.orderSummary")}</h2>
              <div className="mt-4 flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-ink-muted)]">{t("checkout.paymentMethod")}</span>
                  <span className="text-[var(--color-ink)]">{t("checkout.paymentMethodCod")}</span>
                </div>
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
            </div>

            {canCancel && (
              <Button variant="outline" onClick={() => setConfirmOpen(true)} className="w-full justify-center">
                {t("orderDetail.cancelOrder")}
              </Button>
            )}
          </div>
        </div>
      </Container>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title={t("orderDetail.cancelConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">{t("orderDetail.cancelConfirmBody")}</p>
        {cancelError && <p className="mt-3 text-sm text-[var(--color-error)]">{t(checkoutErrorKey(cancelError.code))}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
            {t("orderDetail.keepOrder")}
          </Button>
          <Button variant="dark" onClick={handleCancel} disabled={cancelling}>
            {cancelling ? t("orderDetail.cancelling") : t("orderDetail.cancelOrder")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
