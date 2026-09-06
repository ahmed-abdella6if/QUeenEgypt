import { useEffect, useMemo, useState } from "react";
import { getProductsByIds } from "../services/productService";

/**
 * Revalidates cart items (id + cached price/stock from localStorage)
 * against live Supabase data. Shared by the Cart page (so a stale item is
 * shown clearly rather than silently trusted) and useCheckout (final check
 * before placing an order) — one revalidation implementation, not two.
 * This is UX only: create_order() re-derives price/stock itself server-side
 * regardless of what this reports, so it remains the actual authority.
 *
 * @param {Array<{id: string, price: number, salePrice: number|null}>} items
 */
export function useCartValidation(items) {
  const [liveProducts, setLiveProducts] = useState(null);
  const [revalidating, setRevalidating] = useState(true);

  const itemIdsKey = items.map((item) => item.id).join(",");

  useEffect(() => {
    let cancelled = false;

    if (items.length === 0) {
      setLiveProducts([]);
      setRevalidating(false);
      return undefined;
    }

    setRevalidating(true);
    getProductsByIds(items.map((item) => item.id)).then(({ data }) => {
      if (cancelled) return;
      setLiveProducts(data ?? []);
      setRevalidating(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemIdsKey]);

  const { priceChanges, stockIssues, removed } = useMemo(() => {
    if (!liveProducts) return { priceChanges: [], stockIssues: [], removed: [] };

    const byId = new Map(liveProducts.map((product) => [product.id, product]));
    const nextPriceChanges = [];
    const nextStockIssues = [];
    const nextRemoved = [];

    for (const item of items) {
      const live = byId.get(item.id);

      if (!live || !live.isActive) {
        nextRemoved.push(item);
        continue;
      }

      // A sized line's real price/stock ceiling is its size, not the
      // product row — see create_order(), which is authoritative on this
      // exact same distinction.
      let liveStock = live.stock;
      let livePrice = live.salePrice ?? live.price;

      if (item.sizeId) {
        const liveSize = live.sizes?.find((size) => size.id === item.sizeId);
        if (!liveSize) {
          nextRemoved.push(item);
          continue;
        }
        liveStock = liveSize.stock;
        livePrice = liveSize.salePrice ?? liveSize.price;
      }

      if (liveStock < item.quantity) {
        nextStockIssues.push({ item, available: liveStock });
        continue;
      }

      const cartPrice = item.salePrice ?? item.price;
      if (livePrice !== cartPrice) {
        nextPriceChanges.push({ item, newPrice: livePrice });
      }
    }

    return { priceChanges: nextPriceChanges, stockIssues: nextStockIssues, removed: nextRemoved };
  }, [items, liveProducts]);

  const hasBlockingIssues = stockIssues.length > 0 || removed.length > 0;

  return { revalidating, priceChanges, stockIssues, removed, hasBlockingIssues };
}
