import { useEffect, useState } from "react";
import { getAdminProducts, ADMIN_PRODUCTS_PAGE_SIZE } from "../services/adminService";

/**
 * Drives the Admin Products list. `filters` should be a stable object
 * (memoize at the call site) of { search, categorySlug, activeFilter,
 * stockFilter }. `reloadToken` lets the caller force a refetch (e.g. after
 * a delete/activate toggle) without duplicating the fetch logic.
 */
export function useAdminProducts(filters, page, reloadToken = 0) {
  const [state, setState] = useState({ products: [], count: 0, loading: true, error: null });
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getAdminProducts({ ...filters, page, pageSize: ADMIN_PRODUCTS_PAGE_SIZE }).then(({ data, error }) => {
      if (cancelled) return;
      setState({ products: data?.products ?? [], count: data?.count ?? 0, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, page, reloadToken]);

  return state;
}
