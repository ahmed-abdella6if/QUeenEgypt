import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CookingPot } from "lucide-react";
import Container from "../components/ui/Container";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import LoadingState from "../components/ui/LoadingState";
import { OrderStatusBadge, PaymentStatusBadge } from "../components/orders/OrderStatusBadge";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { trackGuestOrder } from "../services/orderService";
import { checkoutErrorKey } from "../utils/checkoutErrors";
import { formatPrice } from "../utils/money";

function formatDate(iso, lang) {
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

/**
 * Public order lookup for guest checkouts — the only way a guest order is
 * ever read back (see track_guest_order() in the migration). No account,
 * no session; order number + the phone it was placed with is the whole
 * access check, enforced server-side. A logged-in customer's orders live
 * at /account/orders instead, which stays the better path for them.
 */
export default function TrackOrderPage() {
  const { t, lang } = useLanguage();
  const [searchParams] = useSearchParams();

  const [orderNumber, setOrderNumber] = useState(searchParams.get("order") ?? "");
  const [phone, setPhone] = useState("");

  // The actual lookup result is never a real, shareable URL of its own
  // (order number/email are submitted client-side) — the bare form page
  // itself is a legitimate public entry point, unlike account/checkout.
  useSeo({
    title: `${t("trackOrder.title")} | ${t("brand.name")}`,
    description: t("trackOrder.subtitle"),
    path: "/track-order",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [order, setOrder] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setOrder(null);

    const { data, error: lookupError } = await trackGuestOrder(orderNumber.trim(), phone.trim());

    setSubmitting(false);
    if (!data) {
      setError(lookupError ?? { code: "order_not_found" });
      return;
    }
    setOrder(data);
  };

  const address = order?.shippingAddress ?? {};

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("trackOrder.title")}</h1>
        <p className="mt-2 max-w-lg text-[var(--color-ink-muted)]">{t("trackOrder.subtitle")}</p>

        <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-4 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6 sm:max-w-md">
          <Input
            id="track-order-number"
            label={t("trackOrder.orderNumber")}
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
            placeholder="QE-2026-000123"
            required
          />
          <Input
            id="track-order-phone"
            type="tel"
            label={t("trackOrder.phone")}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            autoComplete="tel"
            required
          />
          {error && <p className="text-sm text-[var(--color-error)]">{t(checkoutErrorKey(error.code))}</p>}
          <Button type="submit" disabled={submitting || !orderNumber.trim() || !phone.trim()} className="justify-center">
            {submitting ? t("trackOrder.submitting") : t("trackOrder.submit")}
          </Button>
        </form>

        {submitting && (
          <div className="mt-8">
            <LoadingState count={1} />
          </div>
        )}

        {order && (
          <div className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl text-[var(--color-ink)]">{order.orderNumber}</h2>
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
                <h3 className="text-lg text-[var(--color-ink)]">{t("orderDetail.items")}</h3>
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

                <h3 className="mt-10 text-lg text-[var(--color-ink)]">{t("orderDetail.shippingInfo")}</h3>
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

                {order.history && order.history.length > 0 && (
                  <>
                    <h3 className="mt-10 text-lg text-[var(--color-ink)]">{t("orderDetail.timeline")}</h3>
                    <div className="mt-4 flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5">
                      {order.history.map((entry, index) => {
                        const isCurrent = index === order.history.length - 1;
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
                  </>
                )}
              </div>

              <div className="flex h-fit flex-col gap-6 lg:col-span-1">
                <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
                  <h3 className="text-lg text-[var(--color-ink)]">{t("checkout.orderSummary")}</h3>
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
              </div>
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
