import { Link } from "react-router-dom";
import { CookingPot } from "lucide-react";
import Badge from "../ui/Badge";
import WishlistButton from "./WishlistButton";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";
import { getThumbnailUrl } from "../../utils/imageTransform";

/**
 * `href` is the already-localized product detail path (see
 * src/utils/productLinks.js's getProductPath + localizedPath). The image
 * and the name/price block are each their own <Link> rather than one
 * link wrapping the whole card, so the Add-to-Cart and wishlist buttons —
 * true siblings, not descendants — never end up invalid-HTML-nested
 * inside an anchor.
 */
export default function ProductCard({
  id,
  href,
  image,
  name,
  price,
  salePrice,
  isNew,
  outOfStock,
  onAddToCart,
}) {
  const { t } = useLanguage();
  const onSale = salePrice != null && salePrice < price;
  const discountPercent = onSale ? Math.round((1 - salePrice / price) * 100) : null;

  return (
    <div className="group min-w-0">
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface)]">
        <Link to={href} className="absolute inset-0" aria-label={name}>
          {image ? (
            <img
              src={getThumbnailUrl(image, 400)}
              alt={name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain transition-transform duration-500 ease-[var(--ease-standard)] group-hover:scale-[1.04]"
            />
          ) : (
            // No image yet — a quiet placeholder rather than "loading" copy,
            // which would wrongly imply a fetch still in flight.
            <div className="flex h-full w-full items-center justify-center">
              <CookingPot className="h-8 w-8 text-[var(--color-border-strong)]" strokeWidth={1.25} />
            </div>
          )}
        </Link>

        <div className="pointer-events-none absolute start-3 top-3 flex flex-col gap-1.5">
          {isNew && <Badge tone="primary">{t("common.new")}</Badge>}
          {onSale && (
            <Badge tone="accent">
              {t("common.sale")} {discountPercent > 0 && `-${discountPercent}%`}
            </Badge>
          )}
        </div>

        <WishlistButton
          productId={id}
          className="absolute end-3 top-3 h-8 w-8 opacity-100 transition-opacity duration-200 ease-[var(--ease-standard)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        />

        {!outOfStock && (
          <button
            type="button"
            onClick={onAddToCart}
            className="absolute inset-x-3 bottom-3 translate-y-0 rounded-[var(--radius-sm)] bg-[var(--color-surface)]/95
              py-2.5 text-sm font-medium text-[var(--color-ink)] opacity-100 shadow-[var(--shadow-subtle)]
              transition-all duration-200 ease-[var(--ease-standard)]
              sm:translate-y-2 sm:opacity-0
              sm:group-hover:translate-y-0 sm:group-hover:opacity-100
              sm:focus-visible:translate-y-0 sm:focus-visible:opacity-100"
          >
            {t("common.addToCart")}
          </button>
        )}
      </div>

      <Link to={href} className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <h3 className="min-w-0 text-[15px] text-[var(--color-ink)]">{name}</h3>
        <div className="flex flex-wrap items-baseline gap-x-2 sm:shrink-0">
          {onSale ? (
            <>
              <span className="text-[15px] text-[var(--color-accent)]">{formatPrice(salePrice)}</span>
              <span className="text-xs text-[var(--color-ink-muted)] line-through">{formatPrice(price)}</span>
            </>
          ) : (
            <span className="text-[15px] text-[var(--color-ink-soft)]">{formatPrice(price)}</span>
          )}
        </div>
      </Link>

      {outOfStock && (
        <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{t("common.outOfStock")}</p>
      )}
    </div>
  );
}
