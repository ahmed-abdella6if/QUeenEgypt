import { Link } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import CheckoutForm from "../components/checkout/CheckoutForm";
import CheckoutSummary from "../components/checkout/CheckoutSummary";
import { useCheckout } from "../hooks/useCheckout";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { checkoutErrorKey } from "../utils/checkoutErrors";
import { formatPrice } from "../utils/money";

export default function CheckoutPage() {
  const { t, lang, localizedPath } = useLanguage();

  useSeo({ title: `${t("checkout.title")} | ${t("brand.name")}`, noindex: true });

  const {
    items,
    cartSubtotal,
    revalidating,
    priceChanges,
    stockIssues,
    removed,
    hasBlockingIssues,
    submitting,
    submitError,
    submit,
  } = useCheckout();

  if (items.length === 0) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("checkout.emptyCartTitle")}
          body={t("checkout.emptyCartBody")}
          action={
            <Button as={Link} to={localizedPath("/shop")} variant="outline">
              {t("checkout.goToShop")}
            </Button>
          }
        />
      </Container>
    );
  }

  const productName = (item) => (lang === "ar" ? item.name_ar : item.name_en);
  const hasIssues = removed.length > 0 || stockIssues.length > 0 || priceChanges.length > 0;

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("checkout.title")}</h1>

        {revalidating && <p className="mt-4 text-sm text-[var(--color-ink-muted)]">{t("checkout.revalidating")}</p>}

        {!revalidating && hasIssues && (
          <div className="mt-6 flex flex-col gap-3">
            {removed.map((item) => (
              <div
                key={item.lineId}
                className="rounded-[var(--radius-sm)] border border-[var(--color-error)]/30 bg-[var(--color-error)]/5 px-4 py-3 text-sm text-[var(--color-error)]"
              >
                <p className="font-medium">{t("checkout.removedTitle")}</p>
                <p className="mt-0.5">{t("checkout.removedBody").replace("{name}", productName(item))}</p>
              </div>
            ))}

            {stockIssues.map(({ item, available }) => (
              <div
                key={item.lineId}
                className="rounded-[var(--radius-sm)] border border-[var(--color-error)]/30 bg-[var(--color-error)]/5 px-4 py-3 text-sm text-[var(--color-error)]"
              >
                <p className="font-medium">{t("checkout.stockChangedTitle")}</p>
                <p className="mt-0.5">
                  {t("checkout.stockChangedBody").replace("{count}", available).replace("{name}", productName(item))}
                </p>
              </div>
            ))}

            {priceChanges.map(({ item, newPrice }) => (
              <div
                key={item.lineId}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-4 py-3 text-sm text-[var(--color-ink)]"
              >
                <p className="font-medium">{t("checkout.priceChangedTitle")}</p>
                <p className="mt-0.5 text-[var(--color-ink-soft)]">
                  {t("checkout.priceChangedBody")
                    .replace("{name}", productName(item))
                    .replace("{price}", formatPrice(newPrice))}
                </p>
              </div>
            ))}

            {hasBlockingIssues && (
              <Button as={Link} to={localizedPath("/cart")} variant="outline" className="self-start">
                {t("checkout.goToCart")}
              </Button>
            )}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-16">
          <div className="lg:col-span-2">
            <CheckoutForm
              submitting={submitting}
              disabled={revalidating || hasBlockingIssues}
              onSubmit={submit}
            />
            {submitError && (
              <p className="mt-4 text-sm text-[var(--color-error)]">{t(checkoutErrorKey(submitError.code))}</p>
            )}
          </div>

          <div className="lg:col-span-1">
            <CheckoutSummary items={items} subtotal={cartSubtotal} />
          </div>
        </div>
      </Container>
    </div>
  );
}
