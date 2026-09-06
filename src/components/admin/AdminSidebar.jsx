import { Link, NavLink } from "react-router-dom";
import { LayoutDashboard, ShoppingBag, Package, Tags, Users, LogOut, ArrowLeft } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

const NAV_ITEMS = [
  { key: "dashboard", path: "", icon: LayoutDashboard, labelKey: "admin.nav.dashboard" },
  { key: "orders", path: "orders", icon: ShoppingBag, labelKey: "admin.nav.orders" },
  { key: "products", path: "products", icon: Package, labelKey: "admin.nav.products" },
  { key: "categories", path: "categories", icon: Tags, labelKey: "admin.nav.categories" },
  { key: "customers", path: "customers", icon: Users, labelKey: "admin.nav.customers" },
];

/** Shared between the desktop fixed sidebar and the mobile drawer
 * (AdminShell.jsx) — `onNavigate` closes the drawer on mobile only. */
export default function AdminSidebar({ onNavigate }) {
  const { t, localizedPath } = useLanguage();
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    onNavigate?.();
  };

  return (
    <div className="flex h-full flex-col p-4">
      <Link to={localizedPath("/admin")} onClick={onNavigate} className="px-2 py-3 text-xl text-[var(--color-ink)]">
        {t("admin.brand")}
      </Link>

      <nav className="mt-4 flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.key}
              to={localizedPath(`/admin${item.path ? `/${item.path}` : ""}`)}
              end={item.path === ""}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm
                transition-colors duration-200 ease-[var(--ease-standard)]
                ${isActive ? "bg-[var(--color-surface-muted)] text-[var(--color-ink)]" : "text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"}`
              }
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              {t(item.labelKey)}
            </NavLink>
          );
        })}
      </nav>

      <div className="flex flex-col gap-1 border-t border-[var(--color-border)] pt-4">
        <Link
          to={localizedPath("/")}
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          {t("admin.nav.backToSite")}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-[var(--color-error)] hover:bg-[var(--color-surface-muted)]"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          {t("account.logout")}
        </button>
      </div>
    </div>
  );
}
