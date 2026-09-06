import { useEffect, useState } from "react";
import { getProductBySlug } from "../services/productService";

/**
 * @param {string} slug
 * @returns {{ product: object|null, loading: boolean, error: object|null, notFound: boolean }}
 */
export function useProduct(slug) {
  const [state, setState] = useState({ product: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState({ product: null, loading: true, error: null });

    getProductBySlug(slug).then(({ data, error }) => {
      if (cancelled) return;
      setState({ product: data, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return { ...state, notFound: !state.loading && !state.error && !state.product };
}
