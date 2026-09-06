import { useEffect, useState } from "react";
import { useWishlist } from "../context/WishlistContext";
import { getProductsByIds } from "../services/productService";

/**
 * Resolves the wishlisted product ids (see WishlistContext — just a saved
 * id list, localStorage-backed like the cart) into real product data, live
 * from Supabase rather than a stale snapshot — a wishlist is a bookmark,
 * not a purchase commitment, so price/availability should always reflect
 * the current catalog. A product that's gone inactive since being saved is
 * quietly dropped rather than shown broken.
 */
export function useWishlistProducts() {
  const { productIds } = useWishlist();
  const [state, setState] = useState({ products: [], loading: true, error: null });

  useEffect(() => {
    if (productIds.length === 0) {
      setState({ products: [], loading: false, error: null });
      return undefined;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getProductsByIds(productIds).then(({ data, error }) => {
      if (cancelled) return;
      setState({ products: (data ?? []).filter((product) => product.isActive), loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [productIds]);

  return state;
}
