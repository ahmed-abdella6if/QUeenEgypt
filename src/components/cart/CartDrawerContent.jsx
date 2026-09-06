import { Link } from "react-router-dom";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import CartLineItem from "./CartLineItem";
import { useLanguage } from "../../context/LanguageContext";
import { useCart } from "../../context/CartContext";
import { formatPrice } from "../../utils/money";

export default function CartDrawerContent({ onClose }) {
  const { t, localizedPath } = useLanguage();
  const { items, cartSubtotal } = useCart();

  if (items.length === 0) {
    return (
      <div>
        <EmptyState title={t("cart.emptyTitle")} body={t("cart.emptyBody")} />
        <div className="mt-2 text-center">
          <Button as={Link} to={localizedPath("/shop")} variant="outline" onClick={onClose}>
            {t("cart.continueShopping")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="divide-y divide-[var(--color-border)]">
        {items.map((item) => (
          <CartLineItem key={item.lineId} item={item} compact onNavigate={onClose} />
        ))}
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--color-ink-muted)]">{t("cart.subtotal")}</span>
          <span className="text-[var(--color-ink)]">{formatPrice(cartSubtotal)}</span>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Button as={Link} to={localizedPath("/cart")} onClick={onClose}>
            {t("cart.viewCart")}
          </Button>
          <Button as={Link} to={localizedPath("/shop")} variant="ghost" onClick={onClose}>
            {t("cart.continueShopping")}
          </Button>
        </div>
      </div>
    </div>
  );
}
