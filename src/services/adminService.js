import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";

// Same { data, error } / error.code convention as the other services (see
// categoryService.js). Every read here relies on RLS to actually restrict
// data to admins — see supabase/migrations/20260905000000_admin_portal.sql.
// A non-admin calling any of these gets an empty/zero result, never an
// error and never someone else's data, because the underlying RLS
// policies/RPCs gate on is_admin() at the database level, not here.

const PRODUCT_IMAGES_BUCKET = "product-images";

// Matches the threshold baked into admin_dashboard_stats() (see
// supabase/migrations/20260909000000_admin_dashboard_stats.sql) — kept as
// one named constant here since the SQL side can't import it.
export const LOW_STOCK_THRESHOLD = 5;

function notConfiguredError() {
  return { data: null, error: { code: "not_configured", message: "Supabase is not configured." } };
}

function fetchFailedError(err) {
  return { data: null, error: { code: "fetch_failed", message: err?.message ?? "Request failed." } };
}

/** Parses the JSON-encoded {"reason": "..."} message raised by the admin
 * RPCs (see the migration) into { code, ... }. */
function adminRpcError(message) {
  try {
    const parsed = JSON.parse(message ?? "");
    return { code: parsed.reason ?? "unknown", ...parsed };
  } catch {
    return { code: "unknown", message };
  }
}

// =================================================================
// Authorization
// =================================================================

/** Is the signed-in caller an admin? Backed entirely by the is_admin()
 * security-definer function — this is a read of that decision, not the
 * decision itself. */
export async function checkIsAdmin() {
  if (!isSupabaseConfigured) return { data: false, error: null };

  const { data, error } = await supabase.rpc("is_admin");
  if (error) return { data: false, error: fetchFailedError(error).error };
  return { data: Boolean(data), error: null };
}

// =================================================================
// Dashboard
// =================================================================

export async function getDashboardStats() {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("admin_dashboard_stats");
  if (error) return fetchFailedError(error);

  return {
    data: {
      totalOrders: data?.total_orders ?? 0,
      ordersPending: data?.orders_pending ?? 0,
      ordersConfirmed: data?.orders_confirmed ?? 0,
      ordersProcessing: data?.orders_processing ?? 0,
      ordersShipped: data?.orders_shipped ?? 0,
      ordersDelivered: data?.orders_delivered ?? 0,
      ordersCancelled: data?.orders_cancelled ?? 0,
      totalProducts: data?.total_products ?? 0,
      activeProducts: data?.active_products ?? 0,
      lowStockProducts: data?.low_stock_products ?? 0,
      outOfStockProducts: data?.out_of_stock_products ?? 0,
      totalSales: Number(data?.total_sales ?? 0),
      salesToday: Number(data?.sales_today ?? 0),
      sales7d: Number(data?.sales_7d ?? 0),
      sales30d: Number(data?.sales_30d ?? 0),
    },
    error: null,
  };
}

// =================================================================
// Orders
// =================================================================

export const ADMIN_ORDERS_PAGE_SIZE = 20;

const ADMIN_ORDER_SELECT = `
  id, order_number, status, payment_status, payment_method,
  subtotal, shipping_fee, total, currency,
  customer_name, customer_email, customer_phone, shipping_address, notes,
  created_at, updated_at
`;

const ADMIN_ORDER_ITEM_SELECT = `
  id, product_id, product_name_en, product_name_ar, product_slug, product_image,
  unit_price, quantity, subtotal, size_label, color_label, set_selections
`;

function normalizeAdminOrderItem(row) {
  return {
    id: row.id,
    productId: row.product_id,
    name_en: row.product_name_en,
    name_ar: row.product_name_ar,
    slug: row.product_slug,
    image: row.product_image,
    unitPrice: Number(row.unit_price),
    quantity: row.quantity,
    subtotal: Number(row.subtotal),
    sizeLabel: row.size_label,
    colorLabel: row.color_label,
    setSelections: (row.set_selections ?? []).map((selection) => ({
      itemLabel_en: selection.item_label_en,
      itemLabel_ar: selection.item_label_ar,
      optionLabel: selection.option_label,
    })),
  };
}

function normalizeAdminOrder(row) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    subtotal: Number(row.subtotal),
    shippingFee: Number(row.shipping_fee),
    total: Number(row.total),
    currency: row.currency,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    shippingAddress: row.shipping_address ?? {},
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: Array.isArray(row.order_items) ? row.order_items.map(normalizeAdminOrderItem) : [],
  };
}

/**
 * @param {object} options
 * @param {string} [options.search] - matches order number, customer name/email/phone
 * @param {string} [options.status] - fulfillment status filter
 * @param {string} [options.paymentStatus]
 * @param {string} [options.dateFrom] - "YYYY-MM-DD", inclusive
 * @param {string} [options.dateTo] - "YYYY-MM-DD", inclusive
 * @param {"newest"|"oldest"} [options.sortBy]
 */
export async function getAdminOrders({
  search,
  status,
  paymentStatus,
  dateFrom,
  dateTo,
  sortBy = "newest",
  page = 0,
  pageSize = ADMIN_ORDERS_PAGE_SIZE,
} = {}) {
  if (!isSupabaseConfigured) return notConfiguredError();

  let query = supabase.from("orders").select(ADMIN_ORDER_SELECT, { count: "exact" });

  if (status) query = query.eq("status", status);
  if (paymentStatus) query = query.eq("payment_status", paymentStatus);
  if (dateFrom) query = query.gte("created_at", `${dateFrom}T00:00:00.000Z`);
  if (dateTo) query = query.lte("created_at", `${dateTo}T23:59:59.999Z`);

  if (search && search.trim()) {
    const term = search.trim().replace(/[%_,]/g, "\\$&");
    query = query.or(
      `order_number.ilike.%${term}%,customer_name.ilike.%${term}%,customer_email.ilike.%${term}%,customer_phone.ilike.%${term}%`
    );
  }

  query = query.order("created_at", { ascending: sortBy === "oldest" });

  const from = page * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) return fetchFailedError(error);

  return { data: { orders: (data ?? []).map(normalizeAdminOrder), count: count ?? 0 }, error: null };
}

export async function getAdminOrderById(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!orderId) return { data: null, error: null };

  const { data, error } = await supabase
    .from("orders")
    .select(`${ADMIN_ORDER_SELECT}, order_items ( ${ADMIN_ORDER_ITEM_SELECT} )`)
    .eq("id", orderId)
    .maybeSingle();

  if (error) return fetchFailedError(error);
  return { data: data ? normalizeAdminOrder(data) : null, error: null };
}

/** The only way fulfillment status changes — routed entirely through
 * admin_update_order_status(), which cannot touch payment_status. */
export async function updateOrderStatus(orderId, status) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: orderId,
    p_status: status,
  });

  if (error) return { data: null, error: adminRpcError(error.message) };
  return { data, error: null };
}

/**
 * Marks a cash-on-delivery order's payment as collected. The only way
 * payment_status becomes "paid" now that there's no payment gateway
 * webhook — see admin_mark_cod_payment_collected() in the migration, which
 * refuses on non-COD orders and already-paid orders.
 */
export async function markCodPaymentCollected(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("admin_mark_cod_payment_collected", { p_order_id: orderId });

  if (error) return { data: null, error: adminRpcError(error.message) };
  return { data, error: null };
}

/**
 * Read-only audit log of what's been queued to notify the customer about
 * this order (order confirmed, status changes) — see order_notifications
 * in the migration. Sending happens via send-order-notifications (Resend),
 * triggered right after the action that queues a row; this just shows
 * what's pending/sent/failed for this order.
 */
export async function getOrderNotifications(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!orderId) return { data: [], error: null };

  const { data, error } = await supabase
    .from("order_notifications")
    .select("id, type, recipient_email, subject, status, created_at, sent_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });

  if (error) return fetchFailedError(error);
  return { data: data ?? [], error: null };
}

// =================================================================
// Products
// =================================================================

export const ADMIN_PRODUCTS_PAGE_SIZE = 20;

const ADMIN_PRODUCT_SELECT = `
  id, category_id, name_en, name_ar, description_en, description_ar,
  slug, sku, price, sale_price, stock, is_active, is_featured, is_new,
  created_at, updated_at,
  categories ( id, name_en, name_ar, slug ),
  product_images ( id, image_url, sort_order, color_id )
`;

// Only the single-product fetch (the edit page) needs sizes/colors — the
// list page never renders them, so this stays a separate, richer select
// rather than making every list row carry data nothing displays.
const ADMIN_PRODUCT_DETAIL_SELECT = `
  ${ADMIN_PRODUCT_SELECT},
  product_sizes ( id, label, price, sale_price, stock, sort_order ),
  product_colors ( id, label, swatch_hex, sort_order ),
  product_set_items ( id, label_en, label_ar, sort_order, product_set_item_options ( id, label, sort_order ) )
`;

/** A color's own photos are rows in the same product_images table as the
 * general gallery, distinguished only by color_id — split them apart here
 * so the rest of the app can keep treating `product.images` as exactly
 * what it always was (the general gallery, never a color's photos). */
function normalizeAdminProduct(row) {
  const allImages = [...(row.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const generalImages = allImages.filter((image) => !image.color_id);

  const colorImagesByColorId = new Map();
  for (const image of allImages) {
    if (!image.color_id) continue;
    if (!colorImagesByColorId.has(image.color_id)) colorImagesByColorId.set(image.color_id, []);
    colorImagesByColorId.get(image.color_id).push(image);
  }

  const sizes = [...(row.product_sizes ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const colors = [...(row.product_colors ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const setItems = [...(row.product_set_items ?? [])].sort((a, b) => a.sort_order - b.sort_order);

  return {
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
    isActive: row.is_active,
    isFeatured: row.is_featured,
    isNew: row.is_new,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    images: generalImages.map((image) => ({ id: image.id, url: image.image_url, sortOrder: image.sort_order })),
    sizes: sizes.map((size) => ({
      id: size.id,
      label: size.label,
      price: Number(size.price),
      salePrice: size.sale_price != null ? Number(size.sale_price) : null,
      stock: size.stock,
      sortOrder: size.sort_order,
    })),
    colors: colors.map((color) => ({
      id: color.id,
      label: color.label,
      swatchHex: color.swatch_hex,
      sortOrder: color.sort_order,
      images: (colorImagesByColorId.get(color.id) ?? []).map((image) => ({ id: image.id, url: image.image_url, sortOrder: image.sort_order })),
    })),
    setItems: setItems.map((item) => ({
      id: item.id,
      label_en: item.label_en,
      label_ar: item.label_ar,
      sortOrder: item.sort_order,
      options: [...(item.product_set_item_options ?? [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((option) => ({ id: option.id, label: option.label, sortOrder: option.sort_order })),
    })),
  };
}

function mapProductWriteError(err) {
  if (err?.code === "23505") {
    if (err.message?.includes("slug")) return { code: "duplicate_slug", message: err.message };
    if (err.message?.includes("sku")) return { code: "duplicate_sku", message: err.message };
    return { code: "duplicate", message: err.message };
  }
  if (err?.code === "23514") {
    if (err.message?.includes("slug_format")) return { code: "invalid_slug", message: err.message };
    if (err.message?.includes("sale_price")) return { code: "invalid_sale_price", message: err.message };
    if (err.message?.includes("stock")) return { code: "invalid_stock", message: err.message };
    if (err.message?.includes("price")) return { code: "invalid_price", message: err.message };
    if (err.message?.includes("name")) return { code: "invalid_name", message: err.message };
    return { code: "invalid_input", message: err.message };
  }
  if (err?.code === "23503") return { code: "invalid_category", message: err.message };
  return fetchFailedError(err).error;
}

/** Builds the DB row from form state. A field left `undefined` (rather
 * than an explicit value) is omitted from the request entirely — JSON.
 * stringify drops undefined-valued keys — so this also works as a partial
 * PATCH builder for e.g. a bare active-status toggle from the list page. */
function productPayloadToRow(payload) {
  return {
    category_id: payload.categoryId === undefined ? undefined : payload.categoryId || null,
    name_en: payload.name_en?.trim(),
    name_ar: payload.name_ar?.trim(),
    description_en: payload.description_en === undefined ? undefined : payload.description_en?.trim() || null,
    description_ar: payload.description_ar === undefined ? undefined : payload.description_ar?.trim() || null,
    slug: payload.slug?.trim(),
    sku: payload.sku === undefined ? undefined : payload.sku?.trim() || null,
    price: payload.price,
    sale_price: payload.salePrice === undefined ? undefined : payload.salePrice === "" || payload.salePrice == null ? null : payload.salePrice,
    stock: payload.stock,
    is_active: payload.isActive,
    is_featured: payload.isFeatured,
    is_new: payload.isNew,
  };
}

/**
 * @param {object} options
 * @param {string} [options.search] - matches name_en, name_ar, sku
 * @param {string} [options.categorySlug]
 * @param {"active"|"inactive"} [options.activeFilter]
 * @param {"low"|"out"|"attention"} [options.stockFilter] - "attention" is
 *   low-or-out combined, active products only, worst-stock-first — used by
 *   the dashboard's Low Stock widget (see admin_dashboard_stats(), which
 *   counts the same set for its low/out-of-stock cards).
 */
export async function getAdminProducts({
  search,
  categorySlug,
  activeFilter,
  stockFilter,
  page = 0,
  pageSize = ADMIN_PRODUCTS_PAGE_SIZE,
} = {}) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const select = categorySlug ? ADMIN_PRODUCT_SELECT.replace("categories (", "categories!inner (") : ADMIN_PRODUCT_SELECT;
  let query = supabase.from("products").select(select, { count: "exact" });

  if (categorySlug) query = query.eq("categories.slug", categorySlug);
  if (activeFilter === "active") query = query.eq("is_active", true);
  if (activeFilter === "inactive") query = query.eq("is_active", false);
  if (stockFilter === "out") query = query.lte("stock", 0);
  if (stockFilter === "low") query = query.gt("stock", 0).lte("stock", LOW_STOCK_THRESHOLD);
  if (stockFilter === "attention") query = query.eq("is_active", true).lte("stock", LOW_STOCK_THRESHOLD);

  if (search && search.trim()) {
    const term = search.trim().replace(/[%_,]/g, "\\$&");
    query = query.or(`name_en.ilike.%${term}%,name_ar.ilike.%${term}%,sku.ilike.%${term}%`);
  }

  if (stockFilter === "attention") {
    query = query.order("stock", { ascending: true });
  } else {
    query = query.order("created_at", { ascending: false }).order("sort_order", { referencedTable: "product_images" });
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) return fetchFailedError(error);

  return { data: { products: (data ?? []).map(normalizeAdminProduct), count: count ?? 0 }, error: null };
}

export async function getAdminProductById(id) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!id) return { data: null, error: null };

  const { data, error } = await supabase.from("products").select(ADMIN_PRODUCT_DETAIL_SELECT).eq("id", id).maybeSingle();
  if (error) return fetchFailedError(error);
  return { data: data ? normalizeAdminProduct(data) : null, error: null };
}

export async function createProduct(payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const row = productPayloadToRow({ isActive: true, isFeatured: false, isNew: false, ...payload });
  const { data, error } = await supabase.from("products").insert(row).select(ADMIN_PRODUCT_SELECT).single();

  if (error) return { data: null, error: mapProductWriteError(error) };
  return { data: normalizeAdminProduct(data), error: null };
}

/** Only ever touches the `products` row itself — order_items snapshots are
 * separate columns on a separate table and are never re-derived from this,
 * so editing a product (price, name, anything) cannot alter a past order. */
export async function updateProduct(id, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("products")
    .update(productPayloadToRow(payload))
    .eq("id", id)
    .select(ADMIN_PRODUCT_SELECT)
    .single();

  if (error) return { data: null, error: mapProductWriteError(error) };
  return { data: normalizeAdminProduct(data), error: null };
}

/**
 * Refuses to hard-delete a product with order history (order_items.
 * product_id references products ON DELETE SET NULL, so it would be
 * schema-safe either way — every display field on order_items is a
 * snapshot column, not a join — but deactivating is the safer default the
 * brief asks for, and a hard delete of a product still shown in past
 * orders serves no purpose here since is_active=false already hides it).
 */
export async function deleteProduct(id) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { count, error: countError } = await supabase
    .from("order_items")
    .select("id", { count: "exact", head: true })
    .eq("product_id", id);

  if (countError) return fetchFailedError(countError);

  if (count > 0) {
    return { data: null, error: { code: "has_order_history", message: "Product has order history." } };
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return fetchFailedError(error);
  return { data: true, error: null };
}

// =================================================================
// Product images
// =================================================================

function extractStoragePath(imageUrl) {
  const marker = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  const index = imageUrl?.indexOf(marker) ?? -1;
  return index === -1 ? null : imageUrl.slice(index + marker.length);
}

/** @param {string} productId @param {File} file @param {string|null} [colorId] - when set, the photo belongs
 * to that color's own gallery instead of the product's general one (see product_images.color_id). */
export async function uploadProductImage(productId, file, colorId = null) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = colorId
    ? `${productId}/colors/${colorId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    : `${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, file, { cacheControl: "3600" });
  if (uploadError) return { data: null, error: { code: "image_upload_failed", message: uploadError.message } };

  const { data: publicUrlData } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);

  let lastImageQuery = supabase.from("product_images").select("sort_order").eq("product_id", productId);
  lastImageQuery = colorId ? lastImageQuery.eq("color_id", colorId) : lastImageQuery.is("color_id", null);
  const { data: lastImage } = await lastImageQuery.order("sort_order", { ascending: false }).limit(1).maybeSingle();

  const nextSortOrder = (lastImage?.sort_order ?? -1) + 1;

  const { data, error } = await supabase
    .from("product_images")
    .insert({ product_id: productId, color_id: colorId, image_url: publicUrlData.publicUrl, sort_order: nextSortOrder })
    .select()
    .single();

  if (error) {
    // Keep storage and the database from drifting apart if the row insert
    // failed after the file upload already succeeded.
    await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
    return { data: null, error: { code: "image_upload_failed", message: error.message } };
  }

  return { data: { id: data.id, url: data.image_url, sortOrder: data.sort_order }, error: null };
}

export async function deleteProductImage(image) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error } = await supabase.from("product_images").delete().eq("id", image.id);
  if (error) return { data: null, error: { code: "image_delete_failed", message: error.message } };

  const path = extractStoragePath(image.url ?? image.image_url);
  if (path) {
    // Best-effort — the row is already gone, so a storage cleanup failure
    // here shouldn't block the admin's action or surface as an error.
    await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
  }

  return { data: true, error: null };
}

/** @param {string} productId @param {string[]} orderedImageIds @param {string|null} [colorId] */
export async function reorderProductImages(productId, orderedImageIds, colorId = null) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error } = await supabase.rpc("admin_reorder_product_images", {
    p_product_id: productId,
    p_image_ids: orderedImageIds,
    p_color_id: colorId,
  });

  if (error) return { data: null, error: { code: "reorder_failed", message: error.message } };
  return { data: true, error: null };
}

// =================================================================
// Product sizes
// =================================================================

function mapSizeWriteError(err) {
  if (err?.code === "23514") {
    if (err.message?.includes("sale_price")) return { code: "invalid_sale_price", message: err.message };
    if (err.message?.includes("stock")) return { code: "invalid_stock", message: err.message };
    if (err.message?.includes("price")) return { code: "invalid_price", message: err.message };
    if (err.message?.includes("label")) return { code: "invalid_label", message: err.message };
    return { code: "invalid_input", message: err.message };
  }
  return fetchFailedError(err).error;
}

function normalizeSize(row) {
  return {
    id: row.id,
    label: row.label,
    price: Number(row.price),
    salePrice: row.sale_price != null ? Number(row.sale_price) : null,
    stock: row.stock,
    sortOrder: row.sort_order,
  };
}

/** @param {string} productId @param {{label: string, price: number, salePrice?: number|null, stock: number, sortOrder?: number}} payload */
export async function createProductSize(productId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("product_sizes")
    .insert({
      product_id: productId,
      label: payload.label?.trim(),
      price: payload.price,
      sale_price: payload.salePrice === "" || payload.salePrice == null ? null : payload.salePrice,
      stock: payload.stock,
      sort_order: payload.sortOrder ?? 0,
    })
    .select()
    .single();

  if (error) return { data: null, error: mapSizeWriteError(error) };
  return { data: normalizeSize(data), error: null };
}

export async function updateProductSize(sizeId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const patch = {};
  if (payload.label !== undefined) patch.label = payload.label.trim();
  if (payload.price !== undefined) patch.price = payload.price;
  if (payload.salePrice !== undefined) patch.sale_price = payload.salePrice === "" || payload.salePrice == null ? null : payload.salePrice;
  if (payload.stock !== undefined) patch.stock = payload.stock;
  if (payload.sortOrder !== undefined) patch.sort_order = payload.sortOrder;

  const { data, error } = await supabase.from("product_sizes").update(patch).eq("id", sizeId).select().single();
  if (error) return { data: null, error: mapSizeWriteError(error) };
  return { data: normalizeSize(data), error: null };
}

export async function deleteProductSize(sizeId) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error } = await supabase.from("product_sizes").delete().eq("id", sizeId);
  if (error) return { data: null, error: fetchFailedError(error).error };
  return { data: true, error: null };
}

function mapSetItemWriteError(err) {
  if (err?.code === "23514") {
    if (err.message?.includes("label")) return { code: "invalid_label", message: err.message };
    return { code: "invalid_input", message: err.message };
  }
  return fetchFailedError(err).error;
}

function normalizeSetItem(row) {
  return { id: row.id, label_en: row.label_en, label_ar: row.label_ar, sortOrder: row.sort_order };
}

/** @param {string} productId @param {{label_en: string, label_ar: string, sortOrder?: number}} payload */
export async function createProductSetItem(productId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("product_set_items")
    .insert({
      product_id: productId,
      label_en: payload.label_en?.trim(),
      label_ar: payload.label_ar?.trim(),
      sort_order: payload.sortOrder ?? 0,
    })
    .select()
    .single();

  if (error) return { data: null, error: mapSetItemWriteError(error) };
  return { data: normalizeSetItem(data), error: null };
}

export async function updateProductSetItem(itemId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const patch = {};
  if (payload.label_en !== undefined) patch.label_en = payload.label_en.trim();
  if (payload.label_ar !== undefined) patch.label_ar = payload.label_ar.trim();
  if (payload.sortOrder !== undefined) patch.sort_order = payload.sortOrder;

  const { data, error } = await supabase.from("product_set_items").update(patch).eq("id", itemId).select().single();
  if (error) return { data: null, error: mapSetItemWriteError(error) };
  return { data: normalizeSetItem(data), error: null };
}

export async function deleteProductSetItem(itemId) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error } = await supabase.from("product_set_items").delete().eq("id", itemId);
  if (error) return { data: null, error: fetchFailedError(error).error };
  return { data: true, error: null };
}

/** Replaces a set item's whole list of size options in one call (delete
 * all, re-insert the given labels in order) — options are edited rarely
 * and as one flat list, so diffing individual add/remove/reorder calls
 * isn't worth the complexity. @param {string} setItemId @param {string[]} labels */
export async function replaceProductSetItemOptions(setItemId, labels) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error: deleteError } = await supabase.from("product_set_item_options").delete().eq("set_item_id", setItemId);
  if (deleteError) return { data: null, error: fetchFailedError(deleteError).error };

  if (labels.length === 0) return { data: [], error: null };

  const { data, error } = await supabase
    .from("product_set_item_options")
    .insert(labels.map((label, index) => ({ set_item_id: setItemId, label, sort_order: index })))
    .select();

  if (error) return { data: null, error: fetchFailedError(error).error };
  return { data: data.map((row) => ({ id: row.id, label: row.label, sortOrder: row.sort_order })), error: null };
}

// =================================================================
// Product colors
// =================================================================

function mapColorWriteError(err) {
  if (err?.code === "23514") {
    if (err.message?.includes("swatch_hex")) return { code: "invalid_swatch", message: err.message };
    if (err.message?.includes("label")) return { code: "invalid_label", message: err.message };
    return { code: "invalid_input", message: err.message };
  }
  return fetchFailedError(err).error;
}

/** @param {string} productId @param {{label: string, swatchHex?: string|null, sortOrder?: number}} payload */
export async function createProductColor(productId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("product_colors")
    .insert({
      product_id: productId,
      label: payload.label?.trim(),
      swatch_hex: payload.swatchHex?.trim() || null,
      sort_order: payload.sortOrder ?? 0,
    })
    .select()
    .single();

  if (error) return { data: null, error: mapColorWriteError(error) };
  return { data: { id: data.id, label: data.label, swatchHex: data.swatch_hex, sortOrder: data.sort_order, images: [] }, error: null };
}

export async function updateProductColor(colorId, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const patch = {};
  if (payload.label !== undefined) patch.label = payload.label.trim();
  if (payload.swatchHex !== undefined) patch.swatch_hex = payload.swatchHex?.trim() || null;
  if (payload.sortOrder !== undefined) patch.sort_order = payload.sortOrder;

  const { data, error } = await supabase.from("product_colors").update(patch).eq("id", colorId).select().single();
  if (error) return { data: null, error: mapColorWriteError(error) };
  return { data: { id: data.id, label: data.label, swatchHex: data.swatch_hex, sortOrder: data.sort_order }, error: null };
}

/** Deleting a color cascades to its own product_images rows (color_id ON
 * DELETE CASCADE) — the rows disappear on their own; this only needs to
 * best-effort clean up their storage objects afterward. */
export async function deleteProductColor(colorId, images = []) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { error } = await supabase.from("product_colors").delete().eq("id", colorId);
  if (error) return { data: null, error: fetchFailedError(error).error };

  const paths = images.map((image) => extractStoragePath(image.url)).filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove(paths);
  }

  return { data: true, error: null };
}

// =================================================================
// Categories
// =================================================================

function mapCategoryWriteError(err) {
  if (err?.code === "23505") return { code: "duplicate_slug", message: err.message };
  if (err?.code === "23514") {
    if (err.message?.includes("slug_format")) return { code: "invalid_slug", message: err.message };
    if (err.message?.includes("name")) return { code: "invalid_name", message: err.message };
    return { code: "invalid_input", message: err.message };
  }
  return fetchFailedError(err).error;
}

export async function getAdminCategories() {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name_en, name_ar, slug, image, is_active, sort_order, created_at")
    .order("sort_order", { ascending: true });

  if (error) return fetchFailedError(error);
  return { data: data ?? [], error: null };
}

/** Uploads a category's photo to the same storage bucket product images
 * use, under a categories/ prefix. categories.image is a plain URL column
 * (no join table like product_images), so this only returns the public
 * URL — the caller is responsible for saving it via createCategory/
 * updateCategory. */
export async function uploadCategoryImage(file) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, file, { cacheControl: "3600" });
  if (uploadError) return { data: null, error: { code: "image_upload_failed", message: uploadError.message } };

  const { data: publicUrlData } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);
  return { data: { url: publicUrlData.publicUrl }, error: null };
}

/** Best-effort cleanup once a category's old photo has actually been
 * replaced/removed in the database — never surfaced as an error, since by
 * the time this runs the category's own `image` field is already correct
 * either way. A URL that isn't one of our own storage objects (or is
 * already gone) is silently ignored. */
export async function deleteCategoryImageFile(imageUrl) {
  const path = extractStoragePath(imageUrl);
  if (!path) return;
  await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
}

export async function createCategory(payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("categories")
    .insert({
      name_en: payload.name_en?.trim(),
      name_ar: payload.name_ar?.trim(),
      slug: payload.slug?.trim(),
      image: payload.image?.trim() || null,
      is_active: payload.isActive ?? true,
      sort_order: payload.sortOrder ?? 0,
    })
    .select()
    .single();

  if (error) return { data: null, error: mapCategoryWriteError(error) };
  return { data, error: null };
}

export async function updateCategory(id, payload) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const patch = {};
  if (payload.name_en !== undefined) patch.name_en = payload.name_en.trim();
  if (payload.name_ar !== undefined) patch.name_ar = payload.name_ar.trim();
  if (payload.slug !== undefined) patch.slug = payload.slug.trim();
  if (payload.image !== undefined) patch.image = payload.image?.trim() || null;
  if (payload.isActive !== undefined) patch.is_active = payload.isActive;
  if (payload.sortOrder !== undefined) patch.sort_order = payload.sortOrder;

  const { data, error } = await supabase.from("categories").update(patch).eq("id", id).select().single();
  if (error) return { data: null, error: mapCategoryWriteError(error) };
  return { data, error: null };
}

/** categories.category_id on products is `on delete set null` — deleting a
 * category is always safe (any products in it just become uncategorized,
 * never blocked or cascaded away).
 *
 * A DELETE blocked entirely by RLS still comes back with no `error` — it
 * just deletes zero rows, which Postgres doesn't treat as a failure (found
 * live: the delete "succeeded" while the row stayed put, before this
 * project had a delete policy for categories at all). `.select()` after
 * the delete returns the row(s) actually removed, so an empty result here
 * is turned into a real, surfaced error instead of a false-positive
 * success. */
export async function deleteCategory(id) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.from("categories").delete().eq("id", id).select();
  if (error) return { data: null, error: fetchFailedError(error).error };
  if (!data || data.length === 0) {
    return { data: null, error: { code: "not_authorized", message: "Category was not deleted." } };
  }
  return { data: true, error: null };
}

// =================================================================
// Customers (aggregated from orders — no separate customers table)
// =================================================================

export const ADMIN_CUSTOMERS_PAGE_SIZE = 20;

export async function getAdminCustomers({ search, page = 0, pageSize = ADMIN_CUSTOMERS_PAGE_SIZE } = {}) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("admin_list_customers", {
    p_search: search?.trim() || null,
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) return fetchFailedError(error);

  const rows = data ?? [];
  return {
    data: {
      customers: rows.map((row) => ({
        email: row.customer_email,
        name: row.customer_name,
        phone: row.customer_phone,
        ordersCount: Number(row.orders_count),
        totalSpent: Number(row.total_spent),
        lastOrderAt: row.last_order_at,
      })),
      count: Number(rows[0]?.total_count ?? 0),
    },
    error: null,
  };
}
