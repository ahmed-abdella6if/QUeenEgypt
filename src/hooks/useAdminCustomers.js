import { useEffect, useState } from "react";
import { getAdminCustomers, ADMIN_CUSTOMERS_PAGE_SIZE } from "../services/adminService";

/** Drives the Admin Customers page — aggregated from orders, paginated. */
export function useAdminCustomers(search, page) {
  const [state, setState] = useState({ customers: [], count: 0, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getAdminCustomers({ search, page, pageSize: ADMIN_CUSTOMERS_PAGE_SIZE }).then(({ data, error }) => {
      if (cancelled) return;
      setState({ customers: data?.customers ?? [], count: data?.count ?? 0, loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [search, page]);

  return state;
}
