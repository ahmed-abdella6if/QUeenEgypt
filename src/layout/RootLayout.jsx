import { Suspense } from "react";
import { Navigate, Outlet, useParams } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import PageLoadingFallback from "../components/ui/PageLoadingFallback";
import { SUPPORTED_LANGS, DEFAULT_LANG } from "../context/LanguageContext";

export default function RootLayout() {
  const { lang } = useParams();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return <Navigate to={`/${DEFAULT_LANG}`} replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Navbar />
      {/* Suspense sits here, not around the whole route tree — a lazy page
          chunk loading in shouldn't make the Navbar/Footer flicker away. */}
      <main className="flex-1">
        <Suspense fallback={<PageLoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
