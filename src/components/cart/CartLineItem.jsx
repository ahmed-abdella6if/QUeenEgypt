import { Link } from "react-router-dom";
import { X, CookingPot } from "lucide-react";
import QuantitySelector from "../product/QuantitySelector";
import { useLanguage } from "../../context/LanguageContext";
import { useCart } from "../../context/CartContext";
import { formatPrice } from "../../utils/money";

/**
 * `issue` (optional) reflects live Supabase revalidation — see
 * useCartValidation — not the localStorage-cached item itself:
 * - { type: "removed" } — product is gone or deactivated since it was added
 * - { type: "insufficientStock", available } — cart quantity exceeds live stock
 * Purely informational here; the row still works normally (remove, navigate
 * to the product). The actual block happens at checkout submission.
 */
export default function CartLineItem({ item, compact = false, onNavigate, issue }) {
  const { t, lang, localizedPath } = useLanguage();
  const { updateQuantity, removeFromCart } = useCart();

  const name = lang === "ar" ? item.name_ar : item.name_en;
  const variantLabel = [item.sizeLabel, item.colorLabel].filter(Boolean).join(" · ");
  const setSelectionsLabel = (item.setSelections ?? [])
    .map((selection) => `${lang === "ar" ? selection.itemLabel_ar : selection.itemLabel_en}: ${selection.optionLabel}`)
    .join(" · ");
  const unitPrice = item.salePrice ?? item.price;
  const lineTotal = unitPrice * item.quantity;
  const href = localizedPath(item.categorySlug ? `/product/${item.categorySlug}/${item.slug}` : "/shop");
  const imageSize = compact ? "h-16 w-16" : "h-24 w-24";
  const isRemoved = issue?.type === "removed";

  return (
    <div className="flex items-start gap-4 py-4">
      <Link
        to={href}
        onClick={onNavigate}
        className={`${imageSize} shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] ${isRemoved ? "opacity-50" : ""}`}
      >
        {item.image ? (
          <img src={item.image} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <CookingPot className="h-6 w-6 text-[var(--color-border-strong)]" strokeWidth={1.25} />
          </div>
        )}
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <Link to={href} onClick={onNavigate} className="min-w-0">
            <p className={`truncate text-[var(--color-ink)] ${compact ? "text-sm" : "text-base"} ${isRemoved ? "opacity-50" : ""}`}>{name}</p>
          </Link>
          <button
            type="button"
            onClick={() => removeFromCart(item.lineId)}
            aria-label={t("cart.remove")}
            className="shrink-0 text-[var(--color-ink-muted)] hover:text-[var(--color-error)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {variantLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{variantLabel}</p>}
        {setSelectionsLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{setSelectionsLabel}</p>}
        <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{formatPrice(unitPrice)}</p>

        {issue?.type === "removed" && (
          <p className="mt-1.5 text-xs text-[var(--color-error)]">{t("cart.unavailable")}</p>
        )}
        {issue?.type === "insufficientStock" && (
          <p className="mt-1.5 text-xs text-[var(--color-error)]">
            {t("cart.onlyLeftInStock").replace("{count}", issue.available)}
          </p>
        )}

        {!isRemoved && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <QuantitySelector
              value={item.quantity}
              max={item.stock}
              onChange={(next) => updateQuantity(item.lineId, next)}
              size="sm"
            />
            <span className="text-sm text-[var(--color-ink)]">{formatPrice(lineTotal)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
