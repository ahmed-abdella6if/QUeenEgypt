import { useEffect, useState } from "react";
import { getProducts, PAGE_SIZE } from "../services/productService";

/**
 * Drives the shop/category product grid. `filters` should be a stable
 * object (memoize it at the call site) containing any of: categorySlug,
 * search, sortBy, minPrice, maxPrice. Changing any filter resets to page 0;
 * calling `loadMore()` appends the next page instead of replacing results.
 */
export function useProductQuery(filters) {
  const [page, setPage] = useState(0);
  const [products, setProducts] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const filterKey = JSON.stringify(filters);

  // Filters changed — reset to the first page.
  useEffect(() => {
    setPage(0);
  }, [filterKey]);

  useEffect(() => {
    let cancelled = false;
    const isFirstPage = page === 0;
    if (isFirstPage) setLoading(true);
    else setLoadingMore(true);

    getProducts({ ...filters, page, pageSize: PAGE_SIZE }).then(({ data, error: fetchError }) => {
      if (cancelled) return;

      if (fetchError) {
        setError(fetchError);
        if (isFirstPage) setProducts([]);
      } else {
        setError(null);
        setCount(data.count);
        setProducts((prev) => (isFirstPage ? data.products : [...prev, ...data.products]));
      }
      setLoading(false);
      setLoadingMore(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, page]);

  const hasMore = products.length < count;

  return {
    products,
    count,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore: () => setPage((p) => p + 1),
  };
}
