import { Suspense } from "react";
import { Navigate, Outlet, useParams } from "react-router-dom";
import PageLoadingFallback from "../components/ui/PageLoadingFallback";
import { SUPPORTED_LANGS, DEFAULT_LANG } from "../context/LanguageContext";

/**
 * Lang validation only — no chrome. Sits above BOTH /admin/login and the
 * authenticated admin shell, so the storefront's Navbar/Footer (RootLayout)
 * never renders for any /admin route, including the login page.
 */
export default function AdminAreaLayout() {
  const { lang } = useParams();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return <Navigate to={`/${DEFAULT_LANG}/admin`} replace />;
  }

  return (
    <Suspense fallback={<PageLoadingFallback />}>
      <Outlet />
    </Suspense>
  );
}
