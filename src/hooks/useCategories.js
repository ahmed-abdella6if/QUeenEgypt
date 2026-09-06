import { useEffect, useState } from "react";
import { getActiveCategories, getCategoryBySlug } from "../services/categoryService";

export function useCategories() {
  const [state, setState] = useState({ categories: [], loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    getActiveCategories().then(({ data, error }) => {
      if (cancelled) return;
      setState({ categories: data ?? [], loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

/**
 * @param {string} slug
 * @returns {{ category: object|null, loading: boolean, error: object|null, notFound: boolean }}
 */
export function useCategory(slug) {
  const [state, setState] = useState({ category: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState({ category: null, loading: true, error: null });

    getCategoryBySlug(slug).then(({ data, error }) => {
      if (cancelled) return;
      setState({ category: data, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return { ...state, notFound: !state.loading && !state.error && !state.category };
}
