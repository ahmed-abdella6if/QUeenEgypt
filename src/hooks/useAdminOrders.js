import { useEffect, useState } from "react";
import { getAdminOrders, getAdminOrderById, ADMIN_ORDERS_PAGE_SIZE } from "../services/adminService";

/**
 * Drives the Admin Orders list. `filters` should be a stable object
 * (memoize at the call site) of { search, status, paymentStatus, sortBy }.
 * `reloadToken` lets the caller force a refetch (e.g. after updating a
 * status) without duplicating the fetch logic.
 */
export function useAdminOrders(filters, page, reloadToken = 0) {
  const [state, setState] = useState({ orders: [], count: 0, loading: true, error: null });
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getAdminOrders({ ...filters, page, pageSize: ADMIN_ORDERS_PAGE_SIZE }).then(({ data, error }) => {
      if (cancelled) return;
      setState({ orders: data?.orders ?? [], count: data?.count ?? 0, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, page, reloadToken]);

  return state;
}

/** A single order with its items, for the Admin Order Detail page.
 * `reloadToken` lets the caller force a refetch after a status update. */
export function useAdminOrder(orderId, reloadToken = 0) {
  const [state, setState] = useState({ order: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState({ order: null, loading: true, error: null });

    getAdminOrderById(orderId).then(({ data, error }) => {
      if (cancelled) return;
      setState({ order: data, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [orderId, reloadToken]);

  return { ...state, notFound: !state.loading && !state.error && !state.order };
}
