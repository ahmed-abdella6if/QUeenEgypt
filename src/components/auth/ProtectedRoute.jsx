import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Guards a route behind an authenticated session. While the initial session
 * check is in flight, renders nothing (matches the Navbar's "present but
 * inert" treatment of the same window, per useAuth().loading) rather than
 * flashing a redirect. Once resolved, unauthenticated visitors are sent to
 * /login with a redirect param carrying the exact path they came from
 * (LoginPage.jsx already reads and decodes this on successful sign-in).
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const { localizedPath } = useLanguage();
  const location = useLocation();

  if (loading) return null;

  if (!isAuthenticated) {
    const redirectTarget = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`${localizedPath("/login")}?redirect=${redirectTarget}`} replace />;
  }

  return children;
}
