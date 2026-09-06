import { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "queen-egypt-wishlist";

const WishlistContext = createContext(null);

/** Same "guest-friendly, localStorage, never blocks on an account" shape as
 * CartContext — a wishlist is just a saved list of product ids, no reason
 * to require sign-in for it. Any invalid persisted content (missing key,
 * corrupted JSON, wrong shape) is silently dropped rather than crashing. */
function readStoredWishlist() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id) => typeof id === "string");
  } catch {
    return [];
  }
}

export function WishlistProvider({ children }) {
  const [productIds, setProductIds] = useState(readStoredWishlist);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(productIds));
    } catch {
      // Storage full, disabled, or unavailable — the wishlist still works
      // for the rest of this session either way.
    }
  }, [productIds]);

  const isWishlisted = (productId) => productIds.includes(productId);

  const toggleWishlist = (productId) => {
    setProductIds((prev) => (prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]));
  };

  const removeFromWishlist = (productId) => {
    setProductIds((prev) => prev.filter((id) => id !== productId));
  };

  const value = {
    productIds,
    wishlistCount: productIds.length,
    isWishlisted,
    toggleWishlist,
    removeFromWishlist,
  };

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
