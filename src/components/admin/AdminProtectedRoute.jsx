import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useIsAdmin } from "../../hooks/useIsAdmin";
import { useLanguage } from "../../context/LanguageContext";
import AdminAccessDenied from "./AdminAccessDenied";

/**
 * Requires BOTH an authenticated session AND admin authorization. The
 * admin check (useIsAdmin -> is_admin()) is a real database read, not a
 * frontend flag — this component is a UX convenience so a non-admin never
 * even sees the admin UI; the actual enforcement is the RLS policies and
 * security-definer RPCs every admin query/write goes through regardless
 * (see supabase/migrations/20260905000000_admin_portal.sql).
 */
export default function AdminProtectedRoute({ children }) {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { localizedPath } = useLanguage();
  const location = useLocation();

  if (authLoading || (isAuthenticated && adminLoading)) return null;

  if (!isAuthenticated) {
    const redirectTarget = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`${localizedPath("/admin/login")}?redirect=${redirectTarget}`} replace />;
  }

  if (!isAdmin) return <AdminAccessDenied />;

  return children;
}
