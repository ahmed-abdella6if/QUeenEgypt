import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { CookingPot } from "lucide-react";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import LoadingState from "../components/ui/LoadingState";
import EmptyState from "../components/ui/EmptyState";
import DataState from "../components/ui/DataState";
import ProductCard from "../components/product/ProductCard";
import { useLanguage } from "../context/LanguageContext";
import { useCategory } from "../hooks/useCategories";
import { useProductQuery } from "../hooks/useProductQuery";
import { useAddToCartHandler } from "../hooks/useAddToCartHandler";
import { useSeo } from "../hooks/useSeo";
import { getProductPath } from "../utils/productLinks";
import { getCategoryDescription } from "../data/categoryCopy";

export default function CategoryPage() {
  const { categorySlug } = useParams();
  const { t, lang, localizedPath } = useLanguage();
  const handleAddToCart = useAddToCartHandler();
  const { category, loading: categoryLoading, error: categoryError, notFound } = useCategory(categorySlug);

  const filters = useMemo(() => ({ categorySlug }), [categorySlug]);
  const { products, count, loading, loadingMore, error, hasMore, loadMore } = useProductQuery(filters);

  const name = category ? (lang === "ar" ? category.name_ar : category.name_en) : "";
  const description = category ? getCategoryDescription(category.slug, lang) : "";

  useSeo({
    title: notFound ? t("categoryPage.notFoundTitle") : name ? `${name} | ${t("brand.name")}` : t("brand.name"),
    description: description || undefined,
    path: notFound ? undefined : `/product/${categorySlug}`,
    noindex: notFound || categoryLoading,
  });

  // An invalid or inactive category slug has nothing to render — show a
  // real not-found message (matches ProductDetailsPage/OrderDetailPage's
  // own notFound pattern) instead of silently bouncing to /shop, which
  // both hides the problem from the visitor and isn't a genuine 404
  // experience for search engines either.
  if (notFound) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("categoryPage.notFoundTitle")}
          body={t("categoryPage.notFoundBody")}
          action={
            <Button as={Link} to={localizedPath("/shop")} variant="outline">
              {t("categoryPage.backToShop")}
            </Button>
          }
        />
      </Container>
    );
  }

  return (
    <div>
      <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <Container className="py-14 sm:py-20">
          {categoryLoading ? (
            <LoadingState count={1} className="max-w-md" />
          ) : categoryError ? (
            <EmptyState
              title={t(categoryError.code === "not_configured" ? "errors.notConfiguredTitle" : "errors.fetchFailedTitle")}
              body={t(categoryError.code === "not_configured" ? "errors.notConfiguredBody" : "errors.fetchFailedBody")}
            />
          ) : (
            <div className="flex flex-col items-center gap-6 text-center lg:flex-row lg:items-center lg:text-start">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]">
                {category?.image ? (
                  <img
                    src={category.image}
                    alt={name}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <CookingPot className="h-10 w-10 text-[var(--color-border-strong)]" strokeWidth={1} />
                )}
              </div>
              <div className="max-w-xl">
                <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{name}</h1>
                {description && <p className="mt-3 text-[var(--color-ink-muted)]">{description}</p>}
                {!loading && !error && (
                  <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
                    {t("categoryPage.productCount").replace("{count}", count)}
                  </p>
                )}
              </div>
            </div>
          )}
        </Container>
      </div>

      <Container className="py-14 sm:py-20">
        <DataState
          loading={loading}
          error={error}
          isEmpty={products.length === 0}
          emptyTitle={t("categoryPage.comingSoonTitle")}
          emptyBody={t("categoryPage.comingSoonBody")}
        >
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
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

          {hasMore && (
            <div className="mt-12 text-center">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? t("common.loading") : t("shopPage.loadMore")}
              </Button>
            </div>
          )}
        </DataState>

        <div className="mt-10 text-center">
          <Button as={Link} to={localizedPath("/shop")} variant="outline">
            {t("categoryPage.backToShop")}
          </Button>
        </div>
      </Container>
    </div>
  );
}
