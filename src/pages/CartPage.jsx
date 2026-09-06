import { useMemo } from "react";
import { Link } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import CartLineItem from "../components/cart/CartLineItem";
import { useLanguage } from "../context/LanguageContext";
import { useCart } from "../context/CartContext";
import { useCartValidation } from "../hooks/useCartValidation";
import { useSeo } from "../hooks/useSeo";
import { formatPrice } from "../utils/money";

export default function CartPage() {
  const { t, localizedPath } = useLanguage();
  const { items, cartSubtotal, clearCart } = useCart();
  const { removed, stockIssues } = useCartValidation(items);

  useSeo({ title: `${t("cartPage.title")} | ${t("brand.name")}`, noindex: true });

  // Keyed by cart line (not product id) so each row can look up its own
  // issue (if any) in O(1) — two different-size lines of the same product
  // must never share one issue lookup. See useCartValidation, which
  // revalidates against live Supabase rather than trusting the
  // localStorage-cached price/stock on the item.
  const issuesById = useMemo(() => {
    const map = new Map();
    removed.forEach((item) => map.set(item.lineId, { type: "removed" }));
    stockIssues.forEach(({ item, available }) => map.set(item.lineId, { type: "insufficientStock", available }));
    return map;
  }, [removed, stockIssues]);

  if (items.length === 0) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("cart.emptyTitle")}
          body={t("cart.emptyBody")}
          action={
            <Button as={Link} to={localizedPath("/shop")} variant="outline">
              {t("cart.continueShopping")}
            </Button>
          }
        />
      </Container>
    );
  }

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <div className="flex items-center justify-between">
          <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("cartPage.title")}</h1>
          <button
            type="button"
            onClick={clearCart}
            className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-error)]"
          >
            {t("cartPage.clearCart")}
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-16">
          <div className="divide-y divide-[var(--color-border)] lg:col-span-2">
            {items.map((item) => (
              <CartLineItem key={item.lineId} item={item} issue={issuesById.get(item.lineId)} />
            ))}
          </div>

          <div className="h-fit rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("cartPage.orderSummary")}</h2>

            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-ink-muted)]">{t("cart.subtotal")}</span>
              <span className="text-[var(--color-ink)]">{formatPrice(cartSubtotal)}</span>
            </div>

            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{t("cartPage.shippingNote")}</p>

            <Button as={Link} to={localizedPath("/checkout")} className="mt-6 w-full justify-center">
              {t("cartPage.checkout")}
            </Button>

            <Button as={Link} to={localizedPath("/shop")} variant="ghost" className="mt-3 w-full">
              {t("cart.continueShopping")}
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
