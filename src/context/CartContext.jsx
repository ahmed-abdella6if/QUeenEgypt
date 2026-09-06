import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fromMinorUnits, sumMinorUnits } from "../utils/money";

const STORAGE_KEY = "queen-egypt-cart";

const CartContext = createContext(null);

/** A cart line's real identity — the same product in two different sizes
 * (or two different set-piece configurations) is two separate lines, never
 * merged into one with an ambiguous size/selection. */
function makeLineId(productId, sizeId, colorId, setSelections) {
  const selectionsKey = (setSelections ?? [])
    .map((selection) => `${selection.itemId}:${selection.optionId}`)
    .sort()
    .join(",");
  return `${productId}::${sizeId ?? ""}::${colorId ?? ""}::${selectionsKey}`;
}

function isValidCartItem(item) {
  return Boolean(
    item &&
      typeof item.id === "string" &&
      typeof item.slug === "string" &&
      typeof item.name_en === "string" &&
      typeof item.name_ar === "string" &&
      typeof item.price === "number" &&
      (item.salePrice === null || typeof item.salePrice === "number") &&
      typeof item.quantity === "number" &&
      item.quantity > 0 &&
      typeof item.stock === "number"
  );
}

/** Reads and validates the persisted cart — never lets bad localStorage
 * content (missing key, corrupted JSON, wrong shape, tampered values)
 * reach the rest of the app. Any invalid entry is silently dropped.
 * lineId/sizeId/colorId are backfilled for carts saved before variants
 * existed, so an old cart isn't wiped out by this change. */
function readStoredCart() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCartItem).map((item) => ({
      sizeId: null,
      sizeLabel: null,
      colorId: null,
      colorLabel: null,
      setSelections: [],
      ...item,
      lineId: item.lineId ?? makeLineId(item.id, item.sizeId, item.colorId, item.setSelections),
    }));
  } catch {
    return [];
  }
}

/**
 * Only the fields the cart UI actually needs — not the full Supabase
 * product record (description, sku, timestamps, etc. never enter the cart).
 *
 * `variant`, when given, is the fully-resolved size/color choice the
 * caller (Product Details) already computed — this never re-derives
 * price/stock/image from the raw product itself once a variant is passed,
 * since those are meaningless at the product level for a sized product
 * (the size is the authority on price and stock; see create_order()).
 * Without a variant (plain products, related-product quick-add), behavior
 * is exactly what it always was.
 */
export function productToCartItem(product, variant = null) {
  const sizeId = variant?.sizeId ?? null;
  const colorId = variant?.colorId ?? null;
  const setSelections = variant?.setSelections ?? [];

  return {
    lineId: makeLineId(product.id, sizeId, colorId, setSelections),
    id: product.id,
    slug: product.slug,
    name_en: product.name_en,
    name_ar: product.name_ar,
    price: variant ? variant.price : product.price,
    salePrice: variant ? (variant.salePrice ?? null) : (product.salePrice ?? null),
    image: variant?.image ?? product.image ?? null,
    stock: variant ? variant.stock : product.stock,
    categorySlug: product.category?.slug ?? null,
    sizeId,
    sizeLabel: variant?.sizeLabel ?? null,
    colorId,
    colorLabel: variant?.colorLabel ?? null,
    setSelections,
  };
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readStoredCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage full, disabled, or unavailable (e.g. private browsing) —
      // the cart still works for the rest of this session either way.
    }
  }, [items]);

  const addToCart = (product, quantity = 1, variant = null) => {
    const cartItem = productToCartItem(product, variant);
    if (cartItem.stock <= 0 || quantity <= 0) return;

    setItems((prev) => {
      const existing = prev.find((item) => item.lineId === cartItem.lineId);

      if (existing) {
        const nextQuantity = Math.min(existing.quantity + quantity, cartItem.stock);
        return prev.map((item) =>
          item.lineId === cartItem.lineId
            ? { ...item, ...cartItem, quantity: nextQuantity } // refresh price/stock/image too
            : item
        );
      }

      const clampedQuantity = Math.max(1, Math.min(quantity, cartItem.stock));
      return [...prev, { ...cartItem, quantity: clampedQuantity }];
    });
  };

  const removeFromCart = (lineId) => {
    setItems((prev) => prev.filter((item) => item.lineId !== lineId));
  };

  const updateQuantity = (lineId, quantity) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineId !== lineId) return item;
        const clamped = Math.max(1, Math.min(quantity, item.stock));
        return { ...item, quantity: clamped };
      })
    );
  };

  const clearCart = () => setItems([]);

  const getCartItem = (lineId) => items.find((item) => item.lineId === lineId);

  const cartItemsCount = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  const cartSubtotal = useMemo(
    () => fromMinorUnits(sumMinorUnits(items, (item) => item.salePrice ?? item.price)),
    [items]
  );

  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);

  const value = {
    items,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    getCartItem,
    cartItemsCount,
    cartSubtotal,
    isCartOpen,
    openCart,
    closeCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
