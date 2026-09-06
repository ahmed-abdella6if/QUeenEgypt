import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import SectionHeader from "../components/ui/SectionHeader";
import LoadingState from "../components/ui/LoadingState";
import EmptyState from "../components/ui/EmptyState";
import Breadcrumbs from "../components/ui/Breadcrumbs";
import ImageGallery from "../components/product/ImageGallery";
import QuantitySelector from "../components/product/QuantitySelector";
import WishlistButton from "../components/product/WishlistButton";
import ProductCard from "../components/product/ProductCard";
import { useLanguage } from "../context/LanguageContext";
import { useCart } from "../context/CartContext";
import { useProduct } from "../hooks/useProduct";
import { useRelatedProducts } from "../hooks/useRelatedProducts";
import { useSeo } from "../hooks/useSeo";
import { getProductPath } from "../utils/productLinks";
import { formatPrice } from "../utils/money";

// Only affects wording/color of the in-stock message — the exact count is
// already shown regardless (see productDetails.stockAvailable), so this
// doesn't change what's disclosed, just draws attention to it near zero.
const LOW_STOCK_THRESHOLD = 5;

export default function ProductDetailsPage() {
  const { categorySlug, productSlug } = useParams();
  const { t, lang, localizedPath } = useLanguage();
  const { addToCart, openCart } = useCart();

  const { product, loading, error, notFound } = useProduct(productSlug);
  const [quantity, setQuantity] = useState(1);
  const [selectedSizeId, setSelectedSizeId] = useState(null);
  const [selectedColorId, setSelectedColorId] = useState(null);
  // { [setItemId]: optionId } — only for set pieces that actually offer a
  // choice (item.options.length > 0); a piece with none never appears here.
  const [selectedSetOptions, setSelectedSetOptions] = useState({});

  const related = useRelatedProducts(product?.category?.slug, product?.id, 4);

  // Reset variant selection (and quantity) whenever a different product
  // loads — a fresh page, a fresh default choice. Defaults to the first
  // in-stock size rather than just the first one, so a customer doesn't
  // land on a sold-out size by default when others are available. Every
  // multi-option set piece also defaults to its first option, so Add to
  // Cart is never blocked waiting on a choice the customer didn't make.
  useEffect(() => {
    if (!product) return;
    const defaultSize = product.sizes.find((size) => size.stock > 0) ?? product.sizes[0] ?? null;
    setSelectedSizeId(defaultSize?.id ?? null);
    setSelectedColorId(product.colors[0]?.id ?? null);
    const defaultSetOptions = {};
    for (const item of product.setItems) {
      if (item.options.length > 0) defaultSetOptions[item.id] = item.options[0].id;
    }
    setSelectedSetOptions(defaultSetOptions);
    setQuantity(1);
  }, [product]);

  const name = product ? (lang === "ar" ? product.name_ar : product.name_en) : "";
  const description = product ? (lang === "ar" ? product.description_ar : product.description_en) : "";

  useSeo({
    title: notFound
      ? t("productDetails.notFoundTitle")
      : name
        ? `${name} | ${t("brand.name")}`
        : t("brand.name"),
    description: description || undefined,
    path: product ? getProductPath(product) : undefined,
    image: product?.images?.[0] || undefined,
    type: "product",
    noindex: notFound || loading,
    jsonLd: product
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name,
          description: description || undefined,
          image: product.images?.length ? product.images : undefined,
          sku: product.sku || undefined,
          offers: {
            "@type": "Offer",
            price: String(product.sizes.length ? Math.min(...product.sizes.map((s) => s.salePrice ?? s.price)) : product.salePrice ?? product.price),
            priceCurrency: "EGP",
            availability: (product.sizes.length ? product.sizes.some((s) => s.stock > 0) : product.stock > 0)
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          },
        }
      : null,
  });

  if (notFound) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t("productDetails.notFoundTitle")}
          body={t("productDetails.notFoundBody")}
          action={
            <Button as={Link} to={localizedPath("/shop")} variant="outline">
              {t("productDetails.backToShop")}
            </Button>
          }
        />
      </Container>
    );
  }

  // Canonical URL: if someone lands on the wrong category segment for this
  // product's slug (stale link, hand-typed URL), redirect to the real one
  // rather than silently rendering under a misleading breadcrumb.
  if (product && product.category && product.category.slug !== categorySlug) {
    return <Navigate to={localizedPath(getProductPath(product))} replace />;
  }

  if (loading) {
    return (
      <Container className="py-14 sm:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <LoadingState count={1} className="[&>div]:aspect-square" />
          <div className="animate-pulse space-y-4">
            <div className="h-4 w-1/3 rounded bg-[var(--color-surface-muted)]" />
            <div className="h-8 w-2/3 rounded bg-[var(--color-surface-muted)]" />
            <div className="h-6 w-1/4 rounded bg-[var(--color-surface-muted)]" />
          </div>
        </div>
      </Container>
    );
  }

  if (error) {
    return (
      <Container className="py-20">
        <EmptyState
          title={t(error.code === "not_configured" ? "errors.notConfiguredTitle" : "errors.fetchFailedTitle")}
          body={t(error.code === "not_configured" ? "errors.notConfiguredBody" : "errors.fetchFailedBody")}
        />
      </Container>
    );
  }

  if (!product) return null;

  const hasSizes = product.sizes.length > 0;
  const hasColors = product.colors.length > 0;
  const activeSize = hasSizes ? product.sizes.find((size) => size.id === selectedSizeId) ?? product.sizes[0] : null;
  const activeColor = hasColors ? product.colors.find((color) => color.id === selectedColorId) ?? product.colors[0] : null;

  // Once a product has sizes, the size is the price/stock authority — the
  // product row's own price/stock stop being what's actually sold (see
  // create_order(), which enforces this exact same rule server-side).
  const effectivePrice = activeSize ? activeSize.price : product.price;
  const effectiveSalePrice = activeSize ? activeSize.salePrice : product.salePrice;
  const effectiveStock = activeSize ? activeSize.stock : product.stock;
  // A color with no photos of its own falls back to the general gallery
  // rather than showing nothing.
  const galleryImages = activeColor?.images?.length ? activeColor.images : product.images;

  const onSale = effectiveSalePrice != null && effectiveSalePrice < effectivePrice;
  const discountPercent = onSale ? Math.round((1 - effectiveSalePrice / effectivePrice) * 100) : null;
  const outOfStock = effectiveStock <= 0;
  const lowStock = !outOfStock && effectiveStock <= LOW_STOCK_THRESHOLD;

  const setItemsWithOptions = product.setItems.filter((item) => item.options.length > 0);
  const hasSetOptions = setItemsWithOptions.length > 0;

  const handleAddToCart = () => {
    if (outOfStock) return;

    // Resolved fresh from current selection (not stale state) — falls back
    // to each piece's first option if a selection is somehow missing.
    const setSelections = setItemsWithOptions.map((item) => {
      const optionId = selectedSetOptions[item.id];
      const option = item.options.find((candidate) => candidate.id === optionId) ?? item.options[0];
      return {
        itemId: item.id,
        itemLabel_en: item.label_en,
        itemLabel_ar: item.label_ar,
        optionId: option.id,
        optionLabel: option.label,
      };
    });

    const variant =
      hasSizes || hasColors || hasSetOptions
        ? {
            sizeId: activeSize?.id ?? null,
            sizeLabel: activeSize?.label ?? null,
            colorId: activeColor?.id ?? null,
            colorLabel: activeColor?.label ?? null,
            setSelections,
            price: effectivePrice,
            salePrice: effectiveSalePrice,
            stock: effectiveStock,
            image: galleryImages[0] ?? null,
          }
        : null;

    // CartContext clamps to stock regardless, but clamping here too keeps
    // what's actually added consistent with what the quantity selector is
    // currently showing (it displays min(quantity, effectiveStock) — see
    // below — since switching sizes can leave `quantity` above the newly
    // selected size's stock until the customer touches the selector again).
    addToCart(product, Math.min(quantity, effectiveStock), variant);
    openCart();
  };

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <Breadcrumbs
          items={[
            { label: t("nav.home"), to: localizedPath("/") },
            ...(product.category
              ? [{ label: lang === "ar" ? product.category.name_ar : product.category.name_en, to: localizedPath(`/product/${product.category.slug}`) }]
              : []),
            { label: name },
          ]}
        />

        <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
          <ImageGallery images={galleryImages} alt={name} />

          <div>
            <h1 className="text-3xl leading-tight text-[var(--color-ink)] sm:text-4xl">{name}</h1>

            <div className="mt-4 flex items-baseline gap-3">
              {onSale ? (
                <>
                  <span className="text-2xl text-[var(--color-accent)]">{formatPrice(effectiveSalePrice)}</span>
                  <span className="text-base text-[var(--color-ink-muted)] line-through">{formatPrice(effectivePrice)}</span>
                  {discountPercent > 0 && <Badge tone="accent">-{discountPercent}%</Badge>}
                </>
              ) : (
                <span className="text-2xl text-[var(--color-ink)]">{formatPrice(effectivePrice)}</span>
              )}
            </div>

            {description && (
              <p className="mt-5 max-w-lg leading-relaxed text-[var(--color-ink-muted)]">{description}</p>
            )}

            {hasColors && (
              <div className="mt-6">
                <p className="text-sm font-medium text-[var(--color-ink-soft)]">
                  {t("productDetails.color")}
                  {activeColor ? `: ${activeColor.label}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.colors.map((color) => {
                    const isActive = activeColor?.id === color.id;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => setSelectedColorId(color.id)}
                        aria-pressed={isActive}
                        aria-label={color.label}
                        title={color.label}
                        className={`h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 transition-colors
                          duration-200 ease-[var(--ease-standard)]
                          ${isActive ? "border-[var(--color-primary)]" : "border-[var(--color-border-strong)] hover:border-[var(--color-ink-muted)]"}`}
                        style={color.swatchHex ? { backgroundColor: color.swatchHex } : undefined}
                      >
                        {!color.swatchHex && color.images[0] && (
                          <img src={color.images[0]} alt="" className="h-full w-full object-cover" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {hasSizes && (
              <div className="mt-6">
                <p className="text-sm font-medium text-[var(--color-ink-soft)]">{t("productDetails.size")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.sizes.map((size) => {
                    const isActive = activeSize?.id === size.id;
                    const sizeSoldOut = size.stock <= 0;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => setSelectedSizeId(size.id)}
                        disabled={sizeSoldOut}
                        aria-pressed={isActive}
                        className={`rounded-[var(--radius-sm)] border px-4 py-2 text-sm transition-colors duration-200 ease-[var(--ease-standard)]
                          ${isActive ? "border-[var(--color-primary)] text-[var(--color-ink)]" : "border-[var(--color-border-strong)] text-[var(--color-ink-soft)]"}
                          ${sizeSoldOut ? "cursor-not-allowed opacity-40 line-through" : "hover:border-[var(--color-primary)]"}`}
                      >
                        {size.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <p className={`mt-5 text-sm ${outOfStock ? "text-[var(--color-error)]" : "text-[var(--color-success)]"}`}>
              {outOfStock ? t("common.outOfStock") : t("productDetails.inStock")}
            </p>

            {!outOfStock && (
              <div className="mt-6 flex items-center gap-4">
                <QuantitySelector value={Math.min(quantity, effectiveStock)} max={effectiveStock} onChange={setQuantity} />
                <span className={`text-xs ${lowStock ? "text-[var(--color-accent)]" : "text-[var(--color-ink-muted)]"}`}>
                  {t(lowStock ? "productDetails.lowStockWarning" : "productDetails.stockAvailable").replace(
                    "{count}",
                    effectiveStock
                  )}
                </span>
              </div>
            )}

            <div className="mt-7 flex items-center gap-3">
              <Button onClick={handleAddToCart} disabled={outOfStock} size="lg" className="flex-1 sm:flex-none">
                {outOfStock ? t("common.outOfStock") : t("common.addToCart")}
              </Button>
              <WishlistButton
                productId={product.id}
                className="h-11 w-11 border border-[var(--color-border-strong)]"
                iconClassName="h-5 w-5"
              />
            </div>

            {product.sku && (
              <p className="mt-8 text-xs text-[var(--color-ink-muted)]">
                {t("productDetails.sku")}: {product.sku}
              </p>
            )}
          </div>
        </div>

        {product.setItems.length > 0 && (
          <section className="mt-14 border-t border-[var(--color-border)] pt-10">
            <h2 className="text-xl text-[var(--color-ink)]">{t("productDetails.setContentsTitle")}</h2>
            <ul className="mt-5 flex flex-col gap-4">
              {product.setItems.map((item) => {
                const itemLabel = lang === "ar" ? item.label_ar : item.label_en;

                if (item.options.length === 0) {
                  return (
                    <li key={item.id} className="flex items-baseline gap-2.5 text-[var(--color-ink-soft)]">
                      <span className="h-1 w-1 shrink-0 rounded-full bg-[var(--color-ink-muted)]" aria-hidden="true" />
                      {itemLabel}
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <p className="text-[var(--color-ink-soft)]">{itemLabel}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {item.options.map((option) => {
                        const isActive = selectedSetOptions[item.id] === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setSelectedSetOptions((prev) => ({ ...prev, [item.id]: option.id }))}
                            aria-pressed={isActive}
                            className={`rounded-[var(--radius-sm)] border px-3.5 py-1.5 text-sm transition-colors duration-200 ease-[var(--ease-standard)]
                              ${isActive ? "border-[var(--color-primary)] text-[var(--color-ink)]" : "border-[var(--color-border-strong)] text-[var(--color-ink-soft)] hover:border-[var(--color-primary)]"}`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {related.products.length > 0 && (
          <section className="mt-20 border-t border-[var(--color-border)] pt-14">
            <SectionHeader title={t("productDetails.relatedTitle")} />
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {related.products.map((related_product) => (
                <ProductCard
                  key={related_product.id}
                  id={related_product.id}
                  href={localizedPath(getProductPath(related_product))}
                  image={related_product.image}
                  name={lang === "ar" ? related_product.name_ar : related_product.name_en}
                  price={related_product.price}
                  salePrice={related_product.salePrice}
                  isNew={related_product.isNew}
                  outOfStock={related_product.outOfStock}
                  onAddToCart={() => {
                    addToCart(related_product, 1);
                    openCart();
                  }}
                />
              ))}
            </div>
          </section>
        )}
      </Container>
    </div>
  );
}
