// All monetary math happens in minor units (piastres, 1/100 EGP) as
// integers, so summing many cart lines never drifts the way repeated
// floating-point addition of decimals can.

export function toMinorUnits(amount) {
  return Math.round(Number(amount) * 100);
}

export function fromMinorUnits(minor) {
  return minor / 100;
}

/**
 * @param {Array} items
 * @param {(item) => number} unitPriceSelector - returns the EGP unit price for an item
 * @returns {number} total in minor units
 */
export function sumMinorUnits(items, unitPriceSelector) {
  return items.reduce((total, item) => total + toMinorUnits(unitPriceSelector(item)) * item.quantity, 0);
}

/**
 * Consistent "1,234 EGP" / "1,234.50 EGP" display — matches the plain
 * "{price} EGP" convention already used across ProductCard and the shop,
 * just with thousands separators and safe rounding for larger cart totals.
 */
export function formatPrice(amount) {
  const value = fromMinorUnits(toMinorUnits(amount));
  const hasFraction = value % 1 !== 0;
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} EGP`;
}
