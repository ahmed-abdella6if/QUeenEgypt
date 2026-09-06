import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import DataState from "../components/ui/DataState";
import ProductCard from "../components/product/ProductCard";
import { useLanguage } from "../context/LanguageContext";
import { useCategories } from "../hooks/useCategories";
import { useProductQuery } from "../hooks/useProductQuery";
import { useAddToCartHandler } from "../hooks/useAddToCartHandler";
import { useSeo } from "../hooks/useSeo";
import { getProductPath } from "../utils/productLinks";
import { SORT_OPTIONS } from "../services/productService";

export default function ShopPage() {
  const { t, lang, localizedPath } = useLanguage();

  useSeo({
    title: `${t("shopPage.title")} | ${t("brand.name")}`,
    description: t("shopPage.subtitle"),
    path: "/shop",
  });
  const handleAddToCart = useAddToCartHandler();
  const { categories } = useCategories();
  const [searchParams, setSearchParams] = useSearchParams();

  const categorySlug = searchParams.get("category") || "";
  const sortBy = searchParams.get("sort") || SORT_OPTIONS.NEWEST;
  const minPriceParam = searchParams.get("min");
  const maxPriceParam = searchParams.get("max");

  // Local, uncommitted price inputs — only pushed into the URL/query on
  // "Apply" so a query doesn't fire on every keystroke.
  const [minInput, setMinInput] = useState(minPriceParam ?? "");
  const [maxInput, setMaxInput] = useState(maxPriceParam ?? "");

  const filters = useMemo(
    () => ({
      categorySlug: categorySlug || undefined,
      sortBy,
      minPrice: minPriceParam ? Number(minPriceParam) : undefined,
      maxPrice: maxPriceParam ? Number(maxPriceParam) : undefined,
    }),
    [categorySlug, sortBy, minPriceParam, maxPriceParam]
  );

  const { products, count, loading, loadingMore, error, hasMore, loadMore } = useProductQuery(filters);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const applyPriceFilter = (event) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (minInput) next.set("min", minInput);
    else next.delete("min");
    if (maxInput) next.set("max", maxInput);
    else next.delete("max");
    setSearchParams(next, { replace: true });
  };

  const clearPriceFilter = () => {
    setMinInput("");
    setMaxInput("");
    const next = new URLSearchParams(searchParams);
    next.delete("min");
    next.delete("max");
    setSearchParams(next, { replace: true });
  };

  const hasPriceFilter = Boolean(minPriceParam || maxPriceParam);

  return (
    <div className="py-14 sm:py-20">
      <Container>
        <div className="max-w-xl">
          <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("shopPage.title")}</h1>
          <p className="mt-3 text-[var(--color-ink-muted)]">{t("shopPage.subtitle")}</p>
        </div>

        {/* Category tabs */}
        <div className="mt-8 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateParam("category", "")}
            className={`rounded-full px-4 py-2 text-sm transition-colors duration-200 ease-[var(--ease-standard)]
              ${!categorySlug
                ? "bg-[var(--color-ink)] text-[var(--color-bg)]"
                : "bg-[var(--color-surface-muted)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
              }`}
          >
            {t("shopPage.allCategories")}
          </button>
          {categories.map((category) => (
            <button
              key={category.slug}
              type="button"
              onClick={() => updateParam("category", category.slug)}
              className={`rounded-full px-4 py-2 text-sm transition-colors duration-200 ease-[var(--ease-standard)]
                ${categorySlug === category.slug
                  ? "bg-[var(--color-ink)] text-[var(--color-bg)]"
                  : "bg-[var(--color-surface-muted)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                }`}
            >
              {lang === "ar" ? category.name_ar : category.name_en}
            </button>
          ))}
        </div>

        {/* Sort + price filter */}
        <div className="mt-6 flex flex-col gap-4 border-y border-[var(--color-border)] py-4 sm:flex-row sm:items-center sm:justify-between">
          <form onSubmit={applyPriceFilter} className="flex flex-wrap items-end gap-3">
            <Input
              id="min-price"
              label={t("shopPage.minPrice")}
              type="number"
              min="0"
              inputMode="numeric"
              value={minInput}
              onChange={(event) => setMinInput(event.target.value)}
              className="w-28"
            />
            <Input
              id="max-price"
              label={t("shopPage.maxPrice")}
              type="number"
              min="0"
              inputMode="numeric"
              value={maxInput}
              onChange={(event) => setMaxInput(event.target.value)}
              className="w-28"
            />
            <Button type="submit" variant="outline" size="sm">
              {t("shopPage.applyPrice")}
            </Button>
            {hasPriceFilter && (
              <Button type="button" variant="ghost" size="sm" onClick={clearPriceFilter}>
                {t("shopPage.clearPrice")}
              </Button>
            )}
          </form>

          <label className="flex items-center gap-2 text-sm text-[var(--color-ink-soft)]">
            {t("shopPage.sortBy")}
            <select
              value={sortBy}
              onChange={(event) => updateParam("sort", event.target.value)}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)]
                px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              <option value={SORT_OPTIONS.NEWEST}>{t("shopPage.sortNewest")}</option>
              <option value={SORT_OPTIONS.PRICE_ASC}>{t("shopPage.sortPriceAsc")}</option>
              <option value={SORT_OPTIONS.PRICE_DESC}>{t("shopPage.sortPriceDesc")}</option>
            </select>
          </label>
        </div>

        {!loading && !error && (
          <p className="mt-4 text-xs text-[var(--color-ink-muted)]">
            {t("shopPage.resultCount").replace("{count}", count)}
          </p>
        )}

        <div className="mt-6">
          <DataState
            loading={loading}
            error={error}
            isEmpty={products.length === 0}
            emptyTitle={t("shopPage.emptyTitle")}
            emptyBody={t("shopPage.emptyBody")}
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
        </div>
      </Container>
    </div>
  );
}
