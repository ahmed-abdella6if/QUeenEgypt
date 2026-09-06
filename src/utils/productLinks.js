/**
 * "/product/:categorySlug/:productSlug" — the un-localized path (no /en or
 * /ar prefix; wrap with useLanguage()'s localizedPath()). Falls back to
 * "/shop" if a product is somehow missing its category or slug, so a link
 * never points nowhere.
 * @param {{ slug: string, category?: { slug: string } }} product
 */
export function getProductPath(product) {
  if (!product?.slug || !product?.category?.slug) return "/shop";
  return `/product/${product.category.slug}/${product.slug}`;
}
