import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { User, Package, Heart, LogOut } from "lucide-react";
import Container from "../components/ui/Container";
import Badge from "../components/ui/Badge";
import DataState from "../components/ui/DataState";
import ProductCard from "../components/product/ProductCard";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { useWishlistProducts } from "../hooks/useWishlistProducts";
import { useAddToCartHandler } from "../hooks/useAddToCartHandler";
import { getProductPath } from "../utils/productLinks";

// Nav order for display. "orders" renders as a real Link to
// /account/orders (Stage 6), not a tab — everything else still switches
// the panel on the right via activeTab.
const NAV_ITEMS = ["account", "orders", "wishlist"];

export default function AccountPage() {
  const { t, lang, localizedPath } = useLanguage();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("account");
  const { products: wishlistProducts, loading: wishlistLoading, error: wishlistError } = useWishlistProducts();
  const handleAddToCart = useAddToCartHandler();

  useSeo({ title: `${t("account.myAccount")} | ${t("brand.name")}`, noindex: true });

  const fullName = user?.user_metadata?.full_name?.trim();
  const email = user?.email ?? "";

  const handleSignOut = async () => {
    await signOut();
    navigate(localizedPath("/"));
  };

  const TAB_META = {
    account: { label: t("account.myAccount"), icon: User },
    orders: { label: t("account.myOrders"), icon: Package },
    wishlist: { label: t("account.wishlist"), icon: Heart },
  };

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("account.title")}</h1>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-4">
          <nav className="flex gap-2 overflow-x-auto lg:col-span-1 lg:flex-col lg:overflow-visible">
            {NAV_ITEMS.map((item) => {
              const { label, icon: Icon } = TAB_META[item];
              const itemClassName = `flex shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm
                transition-colors duration-200 ease-[var(--ease-standard)]`;

              if (item === "orders") {
                return (
                  <Link
                    key={item}
                    to={localizedPath("/account/orders")}
                    className={`${itemClassName} text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                    {label}
                  </Link>
                );
              }

              const active = item === activeTab;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setActiveTab(item)}
                  className={`${itemClassName} ${active ? "bg-[var(--color-surface-muted)] text-[var(--color-ink)]" : "text-[var(--color-ink-soft)] hover:bg-[var(--color-surface-muted)]"}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleSignOut}
              className="flex shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm
                text-[var(--color-error)] transition-colors duration-200 ease-[var(--ease-standard)] hover:bg-[var(--color-surface-muted)]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              {t("account.logout")}
            </button>
          </nav>

          <div className="lg:col-span-3">
            {activeTab === "account" && (
              <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
                <dl className="flex flex-col divide-y divide-[var(--color-border)]">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm text-[var(--color-ink-muted)]">{t("account.name")}</dt>
                    <dd className="text-sm text-[var(--color-ink)]">{fullName || t("account.nameNotSet")}</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm text-[var(--color-ink-muted)]">{t("account.email")}</dt>
                    <dd className="text-sm text-[var(--color-ink)]">{email}</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm text-[var(--color-ink-muted)]">{t("account.status")}</dt>
                    <dd>
                      <Badge tone="primary">{t("account.active")}</Badge>
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {activeTab === "wishlist" && (
              <DataState
                loading={wishlistLoading}
                error={wishlistError}
                isEmpty={wishlistProducts.length === 0}
                emptyTitle={t("account.wishlistTitle")}
                emptyBody={t("account.wishlistBody")}
              >
                <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
                  {wishlistProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      id={product.id}
                      href={localizedPath(getProductPath(product))}
                      image={product.image}
                      name={lang === "ar" ? product.name_ar : product.name_en}
                      price={product.price}
                      salePrice={product.salePrice}
                      isNew={product.isNew}
                      outOfStock={product.outOfStock}
                      onAddToCart={() => handleAddToCart(product)}
                    />
                  ))}
                </div>
              </DataState>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
