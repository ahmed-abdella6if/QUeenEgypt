import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, Search, ShoppingBag, User, LogOut } from "lucide-react";
import Container from "../ui/Container";
import Modal from "../ui/Modal";
import CartDrawerContent from "../cart/CartDrawerContent";
import { useLanguage } from "../../context/LanguageContext";
import { useCart } from "../../context/CartContext";
import { useAuth } from "../../context/AuthContext";
import { useScrolled } from "../../hooks/useScrolled";
import { useCategories } from "../../hooks/useCategories";
import { buildNavItems } from "../../config/navigation";
import SearchOverlay from "./SearchOverlay";

function navLabel(item, lang, t) {
  if (item.labelKey) return t(item.labelKey);
  return lang === "ar" ? item.label_ar : item.label_en;
}

export default function Navbar() {
  const { t, lang, localizedPath } = useLanguage();
  const location = useLocation();
  const scrolled = useScrolled();
  const { categories } = useCategories();
  const navItems = useMemo(() => buildNavItems(categories), [categories]);
  const { cartItemsCount, isCartOpen, openCart, closeCart } = useCart();
  const { isAuthenticated, loading: authLoading, signOut } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const isActive = (path) => location.pathname === localizedPath(path);
  // Account destination is only meaningful once the initial session check
  // resolves — until then the icon stays present but inert, rather than
  // flashing "Login" and then "Account" (or vice versa) a moment later.
  const accountHref = localizedPath(isAuthenticated ? "/account" : "/login");

  const handleMobileSignOut = async () => {
    await signOut();
    setMobileOpen(false);
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300 ease-[var(--ease-standard)]
          ${scrolled
            ? "bg-[var(--color-bg)]/90 backdrop-blur border-b border-[var(--color-border)] shadow-[var(--shadow-subtle)]"
            : "bg-[var(--color-bg)] border-b border-transparent"
          }`}
      >
        <Container className="flex items-center justify-between gap-6 py-4">
          <Link to={localizedPath("/")} className="shrink-0">
            <img src="/logo.png" alt={t("brand.name")} className="h-10 w-auto object-contain sm:h-12" />
          </Link>

          <nav className="hidden items-center gap-8 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.key}
                to={localizedPath(item.path)}
                className={`text-sm transition-colors duration-200 ease-[var(--ease-standard)]
                  ${isActive(item.path)
                    ? "text-[var(--color-ink)]"
                    : "text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  }`}
              >
                {navLabel(item, lang, t)}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t("nav.search")}
              aria-expanded={searchOpen}
              className="rounded-[var(--radius-sm)] p-2 text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
            >
              <Search className="h-5 w-5" strokeWidth={1.5} />
            </button>

            <Link
              to={accountHref}
              aria-label={t(isAuthenticated ? "nav.account" : "nav.login")}
              aria-disabled={authLoading}
              className={`hidden rounded-[var(--radius-sm)] p-2 text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] sm:inline-flex
                ${authLoading ? "pointer-events-none opacity-60" : ""}`}
            >
              <User className="h-5 w-5" strokeWidth={1.5} />
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label={t("nav.cart")}
              aria-expanded={isCartOpen}
              className="relative rounded-[var(--radius-sm)] p-2 text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
            >
              <ShoppingBag className="h-5 w-5" strokeWidth={1.5} />
              {cartItemsCount > 0 && (
                <span
                  className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full
                    bg-[var(--color-accent)] px-1 text-[10px] font-medium text-white"
                >
                  {cartItemsCount}
                </span>
              )}
            </button>

            <div className="hidden lg:inline-flex lg:pl-2">
              <LanguageSwitchLinks />
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t("nav.menu")}
              aria-expanded={mobileOpen}
              className="rounded-[var(--radius-sm)] p-2 text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>
        </Container>
      </header>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />

      <Modal open={isCartOpen} onClose={closeCart} title={t("cart.title")} variant="drawer">
        <CartDrawerContent onClose={closeCart} />
      </Modal>

      <Modal
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={t("brand.name")}
        variant="drawer"
        side="start"
      >
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => (
            <Link
              key={item.key}
              to={localizedPath(item.path)}
              onClick={() => setMobileOpen(false)}
              className={`rounded-[var(--radius-sm)] px-3 py-3 text-base
                ${isActive(item.path)
                  ? "bg-[var(--color-surface-muted)] text-[var(--color-ink)]"
                  : "text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
                }`}
            >
              {navLabel(item, lang, t)}
            </Link>
          ))}
        </nav>

        <div className="mt-4 flex flex-col gap-1 border-t border-[var(--color-border)] pt-4">
          {authLoading ? null : isAuthenticated ? (
            <>
              <Link
                to={localizedPath("/account")}
                onClick={() => setMobileOpen(false)}
                className="rounded-[var(--radius-sm)] px-3 py-3 text-base text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                {t("nav.account")}
              </Link>
              <button
                type="button"
                onClick={handleMobileSignOut}
                className="flex items-center gap-2 rounded-[var(--radius-sm)] px-3 py-3 text-base text-[var(--color-error)] hover:bg-[var(--color-surface-muted)]"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.5} />
                {t("account.logout")}
              </button>
            </>
          ) : (
            <>
              <Link
                to={localizedPath("/login")}
                onClick={() => setMobileOpen(false)}
                className="rounded-[var(--radius-sm)] px-3 py-3 text-base text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                {t("auth.login")}
              </Link>
              <Link
                to={localizedPath("/register")}
                onClick={() => setMobileOpen(false)}
                className="rounded-[var(--radius-sm)] px-3 py-3 text-base text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"
              >
                {t("auth.register")}
              </Link>
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-5">
          <span className="text-sm text-[var(--color-ink-muted)]">{t("nav.language")}</span>
          <LanguageSwitchLinks />
        </div>
      </Modal>
    </>
  );
}

function LanguageSwitchLinks() {
  const { lang, t } = useLanguage();
  const location = useLocation();

  const pathWithLang = (targetLang) => {
    const segments = location.pathname.split("/").filter(Boolean);
    segments[0] = targetLang;
    return `/${segments.join("/")}`;
  };

  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <Link
        to={pathWithLang("en")}
        aria-current={lang === "en" ? "true" : undefined}
        className={lang === "en" ? "text-[var(--color-ink)]" : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"}
      >
        EN
      </Link>
      <span className="text-[var(--color-border-strong)]">/</span>
      <Link
        to={pathWithLang("ar")}
        aria-current={lang === "ar" ? "true" : undefined}
        className={lang === "ar" ? "text-[var(--color-ink)]" : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"}
      >
        AR
      </Link>
      <span className="sr-only">{t("nav.language")}</span>
    </span>
  );
}