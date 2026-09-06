import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";

// Same { data, error } / error.code convention as categoryService.js and
// productService.js.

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

/** Parses the JSON-encoded {"reason": "..."} message raised by create_order()
 * (see the migration) into { code, ... }. */
function parseRpcError(message) {
  try {
    const parsed = JSON.parse(message ?? "");
    return { code: parsed.reason ?? "unknown", ...parsed };
  } catch {
    return { code: "checkout_failed", message };
  }
}

const ORDER_SELECT = `
  id, order_number, status, payment_status, payment_method,
  subtotal, shipping_fee, total, currency,
  customer_name, customer_email, customer_phone, shipping_address, notes,
  created_at, updated_at
`;

const ORDER_ITEM_SELECT = `
  id, product_id, product_name_en, product_name_ar, product_slug, product_image,
  unit_price, quantity, subtotal, size_label, color_label, set_selections
`;

function normalizeOrderItem(row) {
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
    // See create_order(): a resolved, frozen snapshot per multi-option set
    // piece — [{ item_label_en, item_label_ar, option_label }] — null on a
    // product with no set pieces.
    setSelections: (row.set_selections ?? []).map((selection) => ({
      itemLabel_en: selection.item_label_en,
      itemLabel_ar: selection.item_label_ar,
      optionLabel: selection.option_label,
    })),
  };
}

function normalizeOrder(row) {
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
    items: Array.isArray(row.order_items) ? row.order_items.map(normalizeOrderItem) : [],
    // Only present when the row came from track_guest_order() — the
    // regular table-select paths (getOrderById etc.) fetch history
    // separately via getOrderStatusHistory, so this stays undefined there.
    history: Array.isArray(row.order_status_history) ? row.order_status_history : undefined,
  };
}

/**
 * Places a cash-on-delivery order — server-side validated price/stock (see
 * create_order() in the migration). No payment gateway involved: once this
 * resolves, the order is genuinely placed (status "pending"), not
 * pending on anything external.
 *
 * Works signed-in or as a guest. No email is collected or sent — a
 * signed-in caller's order still gets their verified session email for
 * free (create_order() reads it from the JWT), a guest order simply has
 * none; either way it's never used to send anything.
 * @param {{ items: Array<{productId: string, quantity: number, sizeId?: string, colorId?: string}>, customer: object, lang: "en"|"ar" }} params
 * @returns {Promise<{data: {orderId: string, orderNumber: string, total: number, isGuest: boolean}|null, error: object|null}>}
 */
export async function placeOrder({ items, customer, lang }) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const rpcItems = items.map((item) => ({
    product_id: item.productId,
    quantity: item.quantity,
    size_id: item.sizeId ?? null,
    color_id: item.colorId ?? null,
    set_selections: (item.setSelections ?? []).map((selection) => ({
      item_id: selection.itemId,
      option_id: selection.optionId,
    })),
  }));

  const { data, error } = await supabase.rpc("create_order", {
    p_items: rpcItems,
    p_customer: {
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      city: customer.city,
      notes: customer.notes ?? null,
    },
    p_lang: lang,
  });

  if (error) return { data: null, error: parseRpcError(error.message) };

  return {
    data: { orderId: data.order_id, orderNumber: data.order_number, total: Number(data.total), isGuest: Boolean(data.is_guest) },
    error: null,
  };
}

/**
 * Looks up a guest order by order number + the phone it was placed with —
 * the only way a guest order is ever read back (see track_guest_order() in
 * the migration). Works signed out; a wrong number/phone pair and a
 * genuinely nonexistent order both come back as the same "order_not_found"
 * error, so this can't be used to probe whether an order number is real.
 * @param {string} orderNumber
 * @param {string} phone
 */
export async function trackGuestOrder(orderNumber, phone) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("track_guest_order", {
    p_order_number: orderNumber,
    p_phone: phone,
  });

  if (error) return { data: null, error: parseRpcError(error.message) };
  return { data: normalizeOrder(data), error: null };
}

/** The signed-in customer's own orders (RLS enforces this — see the migration), newest first. */
export async function getMyOrders() {
  if (!isSupabaseConfigured) return notConfiguredError();

  // RLS already scopes this to the caller's own orders — .limit() here is a
  // safety cap against unbounded growth over years, not a new pagination UI.
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return fetchFailedError(error);
  return { data: (data ?? []).map(normalizeOrder), error: null };
}

/** A single order (with its items) by internal id — /account/orders/:orderId. RLS-scoped to the caller. */
export async function getOrderById(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!orderId) return { data: null, error: null };

  const { data, error } = await supabase
    .from("orders")
    .select(`${ORDER_SELECT}, order_items ( ${ORDER_ITEM_SELECT} )`)
    .eq("id", orderId)
    .maybeSingle();

  if (error) return fetchFailedError(error);
  return { data: data ? normalizeOrder(data) : null, error: null };
}

/** A single order (with its items) by its public order number — used by Order Success. RLS-scoped to the caller. */
export async function getOrderByNumber(orderNumber) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!orderNumber) return { data: null, error: null };

  const { data, error } = await supabase
    .from("orders")
    .select(`${ORDER_SELECT}, order_items ( ${ORDER_ITEM_SELECT} )`)
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) return fetchFailedError(error);
  return { data: data ? normalizeOrder(data) : null, error: null };
}

/**
 * Cancels the caller's own order — the only way an order can be
 * cancelled by a customer (see cancel_own_order() in the migration, which
 * also restores stock and records history). Refuses once the order has
 * moved past "confirmed" (processing/shipped/delivered), and refuses
 * silently-as-"not found" for an order that isn't the caller's own.
 * @param {string} orderId
 */
export async function cancelOrder(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase.rpc("cancel_own_order", { p_order_id: orderId });

  if (error) return { data: null, error: parseRpcError(error.message) };
  return { data, error: null };
}

/**
 * The real transition history for an order — RLS lets the owning customer
 * or an admin read it (see order_status_history in the migration); no one
 * else gets any rows back. Used by both the customer and admin order
 * detail pages.
 * @param {string} orderId
 */
export async function getOrderStatusHistory(orderId) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!orderId) return { data: [], error: null };

  const { data, error } = await supabase
    .from("order_status_history")
    .select("id, status, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });

  if (error) return fetchFailedError(error);
  return { data: data ?? [], error: null };
}
