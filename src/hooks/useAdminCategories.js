import { useEffect, useState } from "react";
import { getAdminCategories } from "../services/adminService";

/** All categories (active and inactive) for the Admin Categories page.
 * `reloadToken` lets the caller force a refetch after add/edit/toggle. */
export function useAdminCategories(reloadToken = 0) {
  const [state, setState] = useState({ categories: [], loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    getAdminCategories().then(({ data, error }) => {
      if (cancelled) return;
      setState({ categories: data ?? [], loading: false, error });
    });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  return state;
}
