import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";
import { Menu } from "lucide-react";
import AdminSidebar from "../components/admin/AdminSidebar";
import Modal from "../components/ui/Modal";
import PageLoadingFallback from "../components/ui/PageLoadingFallback";
import { useLanguage } from "../context/LanguageContext";

/**
 * The authenticated admin chrome: a fixed sidebar on desktop, a drawer on
 * mobile (reusing the same Modal the storefront's mobile nav/cart use) —
 * rendered only once AdminProtectedRoute has confirmed both auth and admin
 * authorization.
 */
export default function AdminShell() {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)]">
      <div className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-e lg:border-[var(--color-border)] lg:bg-[var(--color-surface)]">
        <AdminSidebar />
      </div>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 lg:hidden">
          <span className="text-lg text-[var(--color-ink)]">{t("admin.brand")}</span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t("nav.menu")}
            className="rounded-[var(--radius-sm)] p-2 text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<PageLoadingFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <Modal open={mobileOpen} onClose={() => setMobileOpen(false)} title={t("admin.brand")} variant="drawer" side="start">
        <AdminSidebar onNavigate={() => setMobileOpen(false)} />
      </Modal>
    </div>
  );
}
