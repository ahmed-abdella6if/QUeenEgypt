import { useEffect, useState } from "react";
import { getMyOrders, getOrderById } from "../services/orderService";

/** The signed-in customer's own orders, newest first — /account/orders. */
export function useOrders() {
  const [state, setState] = useState({ orders: [], loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    getMyOrders().then(({ data, error }) => {
      if (cancelled) return;
      setState({ orders: data ?? [], loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

/**
 * A single order with its items, by internal id — /account/orders/:orderId.
 * RLS on the `orders`/`order_items` tables means this can only ever resolve
 * to an order the signed-in customer owns. `reloadToken` lets the caller
 * force a refetch (e.g. after cancelling) without duplicating fetch logic.
 * @param {string} orderId
 */
export function useOrder(orderId, reloadToken = 0) {
  const [state, setState] = useState({ order: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState({ order: null, loading: true, error: null });

    getOrderById(orderId).then(({ data, error }) => {
      if (cancelled) return;
      setState({ order: data, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [orderId, reloadToken]);

  return { ...state, notFound: !state.loading && !state.error && !state.order };
}
