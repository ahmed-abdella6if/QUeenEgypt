import { useEffect, useState } from "react";
import { getRelatedProducts } from "../services/productService";

/**
 * @param {string|null} categorySlug
 * @param {string|null} excludeProductId
 * @param {number} limit
 */
export function useRelatedProducts(categorySlug, excludeProductId, limit = 4) {
  const [state, setState] = useState({ products: [], loading: true, error: null });

  useEffect(() => {
    if (!categorySlug || !excludeProductId) {
      setState({ products: [], loading: false, error: null });
      return undefined;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getRelatedProducts(categorySlug, excludeProductId, limit).then(({ data, error }) => {
      if (cancelled) return;
      setState({ products: data ?? [], loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [categorySlug, excludeProductId, limit]);

  return state;
}
