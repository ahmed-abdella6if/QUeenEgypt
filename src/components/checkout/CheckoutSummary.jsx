import { CookingPot } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";

/**
 * Read-only order summary for the Checkout page — same price logic as the
 * Cart (unit price = salePrice ?? price), but no quantity editing here;
 * that belongs to the Cart page before checkout starts.
 */
export default function CheckoutSummary({ items, subtotal }) {
  const { t, lang } = useLanguage();

  // Shipping is free for now — this is the one place a future shipping fee
  // would be added (orders.shipping_fee already exists in the schema for it).
  const shippingFee = 0;
  const total = subtotal + shippingFee;

  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
      <h2 className="text-lg text-[var(--color-ink)]">{t("checkout.orderSummary")}</h2>

      <div className="mt-4 flex flex-col divide-y divide-[var(--color-border)]">
        {items.map((item) => {
          const name = lang === "ar" ? item.name_ar : item.name_en;
          const variantLabel = [item.sizeLabel, item.colorLabel].filter(Boolean).join(" · ");
          const setSelectionsLabel = (item.setSelections ?? [])
            .map((selection) => `${lang === "ar" ? selection.itemLabel_ar : selection.itemLabel_en}: ${selection.optionLabel}`)
            .join(" · ");
          const unitPrice = item.salePrice ?? item.price;

          return (
            <div key={item.lineId} className="flex items-center gap-3 py-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                {item.image ? (
                  <img src={item.image} alt={name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <CookingPot className="h-5 w-5 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-[var(--color-ink)]">{name}</p>
                {variantLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{variantLabel}</p>}
                {setSelectionsLabel && <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">{setSelectionsLabel}</p>}
                <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                  {item.quantity} × {formatPrice(unitPrice)}
                </p>
              </div>
              <span className="shrink-0 text-sm text-[var(--color-ink)]">{formatPrice(unitPrice * item.quantity)}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2 border-t border-[var(--color-border)] pt-4 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-[var(--color-ink-muted)]">{t("checkout.subtotal")}</span>
          <span className="text-[var(--color-ink)]">{formatPrice(subtotal)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--color-ink-muted)]">{t("checkout.shipping")}</span>
          <span className="text-[var(--color-ink)]">{t("checkout.freeShipping")}</span>
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-base">
          <span className="text-[var(--color-ink)]">{t("checkout.total")}</span>
          <span className="text-[var(--color-ink)]">{formatPrice(total)}</span>
        </div>
      </div>
    </div>
  );
}
