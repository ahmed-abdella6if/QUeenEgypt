import { useEffect, useState } from "react";
import { getFeaturedProducts, getNewProducts } from "../services/productService";

export function useHomeProducts() {
  const [state, setState] = useState({
    newProducts: [],
    bestSellers: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    Promise.all([getNewProducts(4), getFeaturedProducts(4)]).then(([newRes, featuredRes]) => {
      if (cancelled) return;

      // Either query can fail independently (e.g. one query errors while
      // the other succeeds) — surface an error only if both are unusable.
      const error = newRes.error && featuredRes.error ? newRes.error : null;

      setState({
        newProducts: newRes.data ?? [],
        bestSellers: featuredRes.data ?? [],
        loading: false,
        error,
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
