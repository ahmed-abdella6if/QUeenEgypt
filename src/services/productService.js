import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";

// See categoryService.js for the { data, error } / error.code convention.

function notConfiguredError() {
  return {
    data: null,
    error: { code: "not_configured", message: "Supabase is not configured." },
  };
}

function fetchFailedError(err) {
  return {
    data: null,
    error: { code: "fetch_failed", message: err?.message ?? "Request failed." },
  };
}

export const PAGE_SIZE = 12;

export const SORT_OPTIONS = {
  NEWEST: "newest",
  PRICE_ASC: "price_asc",
  PRICE_DESC: "price_desc",
};

// The base select used everywhere a full product record is needed: the
// owning category (for slug/name) and images sorted by sort_order.
// color_id is included so a variant color's own photos (see
// product_images.color_id) never leak into the general gallery/thumbnail
// on list views that don't otherwise know colors exist.
const PRODUCT_SELECT = `
  id, category_id, name_en, name_ar, description_en, description_ar,
  slug, sku, price, sale_price, stock, is_active, is_featured, is_new,
  created_at, updated_at,
  categories ( id, name_en, name_ar, slug ),
  product_images ( image_url, sort_order, color_id )
`;

// Adds sizes/colors — only fetched where a customer can actually pick a
// variant (Product Details) or where checkout needs to revalidate a
// size's live price/stock (getProductsByIds), not on every list view.
const PRODUCT_DETAIL_SELECT = `
  ${PRODUCT_SELECT},
  product_sizes ( id, label, price, sale_price, stock, sort_order ),
  product_colors ( id, label, swatch_hex, sort_order ),
  product_set_items ( id, label_en, label_ar, sort_order, product_set_item_options ( id, label, sort_order ) )
`;

/** Maps a raw Supabase row onto the shape components consume. `sizes`/
 * `colors` stay empty arrays unless the row came from PRODUCT_DETAIL_SELECT
 * — every existing caller that never asked for variants keeps working
 * unchanged. */
function normalizeProduct(row) {
  const allImages = [...(row.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const generalImages = allImages.filter((image) => !image.color_id).map((image) => image.image_url);

  const product = {
    id: row.id,
    categoryId: row.category_id,
    category: row.categories
      ? { id: row.categories.id, name_en: row.categories.name_en, name_ar: row.categories.name_ar, slug: row.categories.slug }
      : null,
    name_en: row.name_en,
    name_ar: row.name_ar,
    description_en: row.description_en,
    description_ar: row.description_ar,
    slug: row.slug,
    sku: row.sku,
    price: Number(row.price),
    salePrice: row.sale_price != null ? Number(row.sale_price) : null,
    stock: row.stock,
    outOfStock: row.stock <= 0,
    isActive: row.is_active,
    isFeatured: row.is_featured,
    isNew: row.is_new,
    createdAt: row.created_at,
    // First image only, sorted — ProductCard shows one image per card.
    image: generalImages[0] ?? null,
    images: generalImages,
    sizes: [],
    colors: [],
    setItems: [],
  };

  if (row.product_sizes !== undefined) {
    product.sizes = [...row.product_sizes]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((size) => ({
        id: size.id,
        label: size.label,
        price: Number(size.price),
        salePrice: size.sale_price != null ? Number(size.sale_price) : null,
        stock: size.stock,
      }));
  }

  if (row.product_colors !== undefined) {
    const colorImagesByColorId = new Map();
    for (const image of allImages) {
      if (!image.color_id) continue;
      if (!colorImagesByColorId.has(image.color_id)) colorImagesByColorId.set(image.color_id, []);
      colorImagesByColorId.get(image.color_id).push(image.image_url);
    }

    product.colors = [...row.product_colors]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((color) => ({
        id: color.id,
        label: color.label,
        swatchHex: color.swatch_hex,
        images: colorImagesByColorId.get(color.id) ?? [],
      }));
  }

  if (row.product_set_items !== undefined) {
    product.setItems = [...row.product_set_items]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => ({
        id: item.id,
        label_en: item.label_en,
        label_ar: item.label_ar,
        options: [...(item.product_set_item_options ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((option) => ({ id: option.id, label: option.label })),
      }));
  }

  return product;
}

function applySort(query, sortBy) {
  switch (sortBy) {
    case SORT_OPTIONS.PRICE_ASC:
      return query.order("price", { ascending: true });
    case SORT_OPTIONS.PRICE_DESC:
      return query.order("price", { ascending: false });
    case SORT_OPTIONS.NEWEST:
    default:
      return query.order("created_at", { ascending: false });
  }
}

/**
 * The main shop query: active products with optional category/search/price
 * filters, sorting, and range-based pagination.
 *
 * @param {object} options
 * @param {string} [options.categorySlug] - filter to one category by slug
 * @param {string} [options.search] - matches name_en OR name_ar (case-insensitive)
 * @param {string} [options.sortBy] - one of SORT_OPTIONS
 * @param {number} [options.minPrice]
 * @param {number} [options.maxPrice]
 * @param {number} [options.page] - zero-based page index
 * @param {number} [options.pageSize]
 * @returns {Promise<{data: {products: Array, count: number}|null, error: object|null}>}
 */
export async function getProducts({
  categorySlug,
  search,
  sortBy = SORT_OPTIONS.NEWEST,
  minPrice,
  maxPrice,
  page = 0,
  pageSize = PAGE_SIZE,
} = {}) {
  if (!isSupabaseConfigured) return notConfiguredError();

  // Filtering on the embedded `categories` relation requires the `!inner`
  // join modifier — otherwise Postgrest ignores the .eq() on it.
  const select = categorySlug ? PRODUCT_SELECT.replace("categories (", "categories!inner (") : PRODUCT_SELECT;

  let query = supabase.from("products").select(select, { count: "exact" }).eq("is_active", true);

  if (categorySlug) {
    query = query.eq("categories.slug", categorySlug);
  }

  if (search && search.trim()) {
    // Escape characters with special meaning in Postgrest's filter
    // mini-language: % and _ are ilike wildcards, commas separate .or()
    // conditions — all must be literal here, not control characters.
    const term = search.trim().replace(/[%_,]/g, "\\$&");
    // Both language fields are searched regardless of the active UI
    // language, per the brief, so results stay useful either way.
    query = query.or(`name_en.ilike.%${term}%,name_ar.ilike.%${term}%`);
  }

  if (typeof minPrice === "number") query = query.gte("price", minPrice);
  if (typeof maxPrice === "number") query = query.lte("price", maxPrice);

  query = applySort(query, sortBy).order("sort_order", { referencedTable: "product_images" });

  const from = page * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) return fetchFailedError(error);

  return { data: { products: (data ?? []).map(normalizeProduct), count: count ?? 0 }, error: null };
}

/**
 * Product search used by the navbar's search overlay. Thin wrapper over
 * getProducts — kept as its own export so the intent is clear at the call
 * site, per the brief's "implement real product search" requirement.
 * @param {string} term
 * @param {number} limit
 */
export async function searchProducts(term, limit = 6) {
  return getProducts({ search: term, pageSize: limit });
}

/**
 * Featured products for the homepage's "Best Sellers" section.
 * @param {number} limit
 */
export async function getFeaturedProducts(limit = 4) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("is_active", true)
    .eq("is_featured", true)
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(limit);

  if (error) return fetchFailedError(error);
  return { data: (data ?? []).map(normalizeProduct), error: null };
}

/**
 * New-arrival products for the homepage's "New Arrivals" section.
 * @param {number} limit
 */
export async function getNewProducts(limit = 4) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("is_active", true)
    .eq("is_new", true)
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(limit);

  if (error) return fetchFailedError(error);
  return { data: (data ?? []).map(normalizeProduct), error: null };
}

/**
 * A single active product by slug — the public identifier for Product
 * Details (see the /:lang/product/:categorySlug/:productSlug route).
 * Never look up a product by id from the frontend.
 * @param {string} slug
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
export async function getProductBySlug(slug) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!slug) return { data: null, error: null };

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_DETAIL_SELECT)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) return fetchFailedError(error);
  return { data: data ? normalizeProduct(data) : null, error: null };
}

/**
 * Products by id, for checkout's price/stock revalidation — the cart lives
 * in localStorage, so its cached price/stock can be stale by the time the
 * customer actually checks out. Includes inactive products (unlike the
 * other lookups here) so checkout can tell the customer a product was
 * removed, rather than silently dropping it. Needs sizes too (not just
 * colors) — a sized cart line's real stock/price ceiling lives on its
 * size, not the product row, so revalidation has to see the size list.
 * @param {string[]} ids
 */
export async function getProductsByIds(ids) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!ids || ids.length === 0) return { data: [], error: null };

  const { data, error } = await supabase.from("products").select(PRODUCT_DETAIL_SELECT).in("id", ids);

  if (error) return fetchFailedError(error);
  return { data: (data ?? []).map(normalizeProduct), error: null };
}

/**
 * Other active products in the same category, for the Product Details
 * page's "Related Products" section. Excludes the current product.
 * @param {string} categorySlug
 * @param {string} excludeProductId
 * @param {number} limit
 */
export async function getRelatedProducts(categorySlug, excludeProductId, limit = 4) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!categorySlug) return { data: [], error: null };

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT.replace("categories (", "categories!inner ("))
    .eq("is_active", true)
    .eq("categories.slug", categorySlug)
    .neq("id", excludeProductId)
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(limit);

  if (error) return fetchFailedError(error);
  return { data: (data ?? []).map(normalizeProduct), error: null };
}
