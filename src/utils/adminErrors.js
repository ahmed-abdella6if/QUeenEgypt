// Maps an adminService error's `code` (a snake_case reason raised by the
// admin RPCs, e.g. "invalid_status", or a mapped Postgres constraint like
// "duplicate_slug") to a translated "admin.errors.*" i18n key. Anything
// unrecognized falls back to a generic message rather than leaking a raw
// backend reason.

const KNOWN_REASONS = new Set([
  "notAuthorized",
  "invalidStatus",
  "invalidTransition",
  "orderNotFound",
  "alreadyPaid",
  "notCashOnDelivery",
  "orderCancelled",
  "duplicateSlug",
  "duplicateSku",
  "duplicate",
  "invalidSlug",
  "invalidSalePrice",
  "invalidStock",
  "invalidPrice",
  "invalidName",
  "invalidLabel",
  "invalidSwatch",
  "invalidInput",
  "invalidCategory",
  "hasOrderHistory",
  "imageUploadFailed",
  "imageDeleteFailed",
  "reorderFailed",
  "network",
  "notConfigured",
  "fetchFailed",
]);

function toCamelCase(snake) {
  return snake.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());
}

/** @param {string} code — error.code from adminService functions */
export function adminErrorKey(code) {
  const camel = toCamelCase(code ?? "");
  return `admin.errors.${KNOWN_REASONS.has(camel) ? camel : "generic"}`;
}
