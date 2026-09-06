// Maps an order/checkout service error's `code` — a snake_case reason
// raised by create_order()/cancel_own_order() (see the migrations), e.g.
// "insufficient_stock" — to a translated "checkout.errors.*" i18n key.
// Anything unrecognized falls back to a generic message instead of
// leaking a raw backend reason. Reused for order-cancellation errors too
// (OrderDetailPage) rather than a separate namespace — the shared reasons
// (orderNotFound, notAuthenticated, network, ...) already cover it.

const KNOWN_REASONS = new Set([
  "notAuthenticated",
  "emptyCart",
  "invalidCustomerName",
  "invalidCustomerPhone",
  "invalidCustomerAddress",
  "invalidCustomerCity",
  "invalidProduct",
  "duplicateProduct",
  "invalidQuantity",
  "productNotFound",
  "productInactive",
  "insufficientStock",
  "sizeRequired",
  "sizeNotFound",
  "colorNotFound",
  "invalidRequest",
  "checkoutFailed",
  "orderNotFound",
  "cancellationNotAllowed",
  "network",
  "notConfigured",
  "fetchFailed",
]);

function toCamelCase(snake) {
  return snake.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());
}

/** @param {string} code — error.code from orderService.placeOrder()/cancelOrder() */
export function checkoutErrorKey(code) {
  const camel = toCamelCase(code ?? "");
  return `checkout.errors.${KNOWN_REASONS.has(camel) ? camel : "generic"}`;
}
