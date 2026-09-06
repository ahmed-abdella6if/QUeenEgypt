import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useLanguage } from "../context/LanguageContext";
import { useCartValidation } from "./useCartValidation";
import { placeOrder } from "../services/orderService";

/**
 * Drives the Checkout page. Revalidates the cart's cached price/stock
 * against live Supabase data before submitting (the cart is localStorage
 * and can go stale over hours/days) so the customer sees a clear message
 * up front — the actual authoritative check still happens server-side in
 * create_order() regardless; this is UX, not the security boundary.
 *
 * Cash on delivery means there's no external payment step to wait on —
 * once placeOrder() succeeds the order is genuinely placed, so the cart is
 * cleared right here (unlike a gateway flow, there's no "abandoned
 * payment" state that should leave the cart intact).
 *
 * Works signed-in or as a guest (create_order() accepts both — see the
 * migration). A guest's typed phone is carried forward to Order Success
 * via router state, since a guest order can't be looked up through the
 * normal owner-scoped RLS path the way a signed-in customer's can — see
 * OrderSuccessPage / track_guest_order().
 */
export function useCheckout() {
  const { items, cartSubtotal, clearCart } = useCart();
  const { lang, localizedPath } = useLanguage();
  const navigate = useNavigate();

  const { revalidating, priceChanges, stockIssues, removed, hasBlockingIssues } = useCartValidation(items);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const submit = async (customerForm) => {
    setSubmitError(null);
    setSubmitting(true);

    const { data, error } = await placeOrder({
      items: items.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
        sizeId: item.sizeId,
        colorId: item.colorId,
        setSelections: item.setSelections,
      })),
      customer: customerForm,
      lang,
    });

    if (error) {
      setSubmitting(false);
      setSubmitError(error);
      return { success: false, error };
    }

    clearCart();
    navigate(`${localizedPath("/order-success")}?order=${encodeURIComponent(data.orderNumber)}`, {
      state: data.isGuest ? { guestPhone: customerForm.phone } : undefined,
    });
    return { success: true };
  };

  return {
    items,
    cartSubtotal,
    revalidating,
    priceChanges,
    stockIssues,
    removed,
    hasBlockingIssues,
    submitting,
    submitError,
    submit,
  };
}
