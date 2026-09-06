import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import EmptyState from "../components/ui/EmptyState";
import LoadingState from "../components/ui/LoadingState";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { getOrderByNumber, trackGuestOrder } from "../services/orderService";
import { useSeo } from "../hooks/useSeo";
import { checkoutErrorKey } from "../utils/checkoutErrors";
import { formatPrice } from "../utils/money";

/**
 * Cash on delivery means there's no payment gateway to wait behind — by
 * the time useCheckout.submit() navigates here, create_order() has already
 * fully placed the order (status "pending"). So this just fetches the
 * order once and shows it; no polling, no payment_status branching.
 *
 * A signed-in customer's order is fetched the normal RLS-scoped way. A
 * guest order can't be — there's no session to scope to — so a guest
 * arrives here with the phone they just typed carried in router state
 * (see useCheckout), and that's used with track_guest_order() instead. If
 * that state is missing (the page was refreshed or bookmarked), the guest
 * is asked for their phone right here rather than shown a dead end.
 */
export default function OrderSuccessPage() {
  const { t, localizedPath } = useLanguage();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const orderNumber = searchParams.get("order");
  const guestPhoneFromState = location.state?.guestPhone ?? null;

  const [phase, setPhase] = useState(orderNumber ? "loading" : "notFound"); // loading | success | guestLookup | notFound
  const [order, setOrder] = useState(null);
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupSubmitting, setLookupSubmitting] = useState(false);
  const [lookupError, setLookupError] = useState(null);

  useSeo({ title: `${t("orderResult.successTitle")} | ${t("brand.name")}`, noindex: true });

  useEffect(() => {
    if (!orderNumber || authLoading) return undefined;
    let cancelled = false;

    (async () => {
      if (isAuthenticated) {
        const { data } = await getOrderByNumber(orderNumber);
        if (cancelled) return;
        if (data) {
          setOrder(data);
          setPhase("success");
        } else {
          setPhase("notFound");
        }
        return;
      }

      if (guestPhoneFromState) {
        const { data } = await trackGuestOrder(orderNumber, guestPhoneFromState);
        if (cancelled) return;
        if (data) {
          setOrder(data);
          setPhase("success");
        } else {
          setPhase("guestLookup");
        }
        return;
      }

      setPhase("guestLookup");
    })();

    return () => {
      cancelled = true;
    };
  }, [orderNumber, isAuthenticated, authLoading, guestPhoneFromState]);

  const handleLookupSubmit = async (event) => {
    event.preventDefault();
    setLookupSubmitting(true);
    setLookupError(null);

    const { data, error } = await trackGuestOrder(orderNumber, lookupPhone.trim());

    setLookupSubmitting(false);
    if (!data) {
      setLookupError(error ?? { code: "order_not_found" });
      return;
    }
    setOrder(data);
    setPhase("success");
  };

  if (phase === "loading" || authLoading) {
    return (
      <Container className="py-20">
        <LoadingState count={1} />
      </Container>
    );
  }

  if (phase === "notFound") {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("orderResult.orderNotFoundTitle")}
          body={t("orderResult.orderNotFoundBody")}
          action={
            <Button as={Link} to={localizedPath("/account/orders")} variant="outline">
              {t("account.myOrders")}
            </Button>
          }
        />
      </Container>
    );
  }

  if (phase === "guestLookup") {
    return (
      <Container className="py-20">
        <div className="mx-auto max-w-md text-center">
          <h1 className="text-2xl text-[var(--color-ink)]">{t("orderResult.guestLookupTitle")}</h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            {t("orderResult.guestLookupBody").replace("{orderNumber}", orderNumber)}
          </p>
          <form onSubmit={handleLookupSubmit} noValidate className="mt-6 flex flex-col gap-3 text-start">
            <Input
              id="order-success-phone"
              type="tel"
              label={t("trackOrder.phone")}
              value={lookupPhone}
              onChange={(event) => setLookupPhone(event.target.value)}
              autoComplete="tel"
              required
            />
            {lookupError && <p className="text-sm text-[var(--color-error)]">{t(checkoutErrorKey(lookupError.code))}</p>}
            <Button type="submit" disabled={lookupSubmitting} className="justify-center">
              {lookupSubmitting ? t("orderResult.guestLookupSubmitting") : t("orderResult.guestLookupSubmit")}
            </Button>
          </form>
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-20">
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-3xl text-[var(--color-ink)]">{t("orderResult.successTitle")}</h1>
        <p className="mt-3 text-[var(--color-ink-muted)]">{t("orderResult.successBody")}</p>

        <div className="mt-8 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6 text-start">
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-[var(--color-ink-muted)]">{t("orderResult.orderNumber")}</span>
            <span className="text-[var(--color-ink)]">{order.orderNumber}</span>
          </div>
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-[var(--color-ink-muted)]">{t("orderResult.total")}</span>
            <span className="text-[var(--color-ink)]">{formatPrice(order.total)}</span>
          </div>
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-[var(--color-ink-muted)]">{t("checkout.paymentMethod")}</span>
            <span className="text-[var(--color-ink)]">{t("checkout.paymentMethodCod")}</span>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <Button
            as={Link}
            to={
              isAuthenticated
                ? localizedPath(`/account/orders/${order.id}`)
                : `${localizedPath("/track-order")}?order=${encodeURIComponent(order.orderNumber)}`
            }
            variant="dark"
          >
            {t("orderResult.viewOrder")}
          </Button>
          {isAuthenticated && (
            <Button as={Link} to={localizedPath("/account/orders")} variant="outline">
              {t("account.myOrders")}
            </Button>
          )}
          <Button as={Link} to={localizedPath("/shop")} variant="outline">
            {t("orderResult.continueShopping")}
          </Button>
        </div>

        {!isAuthenticated && <p className="mt-5 text-xs text-[var(--color-ink-muted)]">{t("orderResult.guestTrackNote")}</p>}
      </div>
    </Container>
  );
}
