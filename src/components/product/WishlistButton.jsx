import { Heart } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { useWishlist } from "../../context/WishlistContext";

export default function WishlistButton({ productId, className = "", iconClassName = "h-4 w-4" }) {
  const { t } = useLanguage();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const wishlisted = isWishlisted(productId);

  return (
    <button
      type="button"
      onClick={() => toggleWishlist(productId)}
      aria-pressed={wishlisted}
      aria-label={t("common.wishlist")}
      className={`flex items-center justify-center rounded-full bg-[var(--color-surface)]/90
        text-[var(--color-ink-soft)] transition-colors duration-200 ease-[var(--ease-standard)]
        hover:text-[var(--color-accent)] ${className}`}
    >
      <Heart className={iconClassName} strokeWidth={1.75} fill={wishlisted ? "currentColor" : "none"} />
    </button>
  );
}
