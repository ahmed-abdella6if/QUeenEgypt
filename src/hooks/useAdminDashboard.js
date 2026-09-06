import { useEffect, useState } from "react";
import { getDashboardStats, getAdminOrders, getAdminProducts } from "../services/adminService";

export const RECENT_ORDERS_LIMIT = 5;
export const LOW_STOCK_WIDGET_LIMIT = 8;

/** Drives the whole Admin Dashboard in three parallel, targeted requests —
 * real database counts (admin_dashboard_stats(), one round trip), the 5
 * newest orders, and the worst-stocked active products — never a fetch of
 * every order or every product just to summarize them client-side. */
export function useAdminDashboard() {
  const [state, setState] = useState({ stats: null, recentOrders: [], lowStockProducts: [], loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      getDashboardStats(),
      getAdminOrders({ page: 0, pageSize: RECENT_ORDERS_LIMIT, sortBy: "newest" }),
      getAdminProducts({ stockFilter: "attention", page: 0, pageSize: LOW_STOCK_WIDGET_LIMIT }),
    ]).then(([statsResult, ordersResult, productsResult]) => {
      if (cancelled) return;
      setState({
        stats: statsResult.data,
        recentOrders: ordersResult.data?.orders ?? [],
        lowStockProducts: productsResult.data?.products ?? [],
        loading: false,
        error: statsResult.error,
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
