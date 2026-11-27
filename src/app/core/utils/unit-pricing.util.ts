/**
 * Pure pricing and discount calculation helpers for units and pricing packages.
 * Supports both snake_case (backend API) and camelCase (normalized frontend DTO) keys.
 */

export interface IPricedCatalogItem {
  readonly price_egp?: number | null;
  readonly priceEgp?: number | null;
  readonly original_price_egp?: number | null;
  readonly originalPriceEgp?: number | null;
  readonly is_discounted?: boolean | null;
  readonly isDiscounted?: boolean | null;
  readonly discount_percentage?: number | null;
  readonly discountPercentage?: number | null;
}

/**
 * Returns the effective price in EGP (defaults to 0 when absent).
 */
export function getEffectivePriceEgp(item?: IPricedCatalogItem | null): number {
  if (!item) return 0;
  const price = item.price_egp ?? item.priceEgp ?? 0;
  return Number.isFinite(price) && price > 0 ? price : 0;
}

/**
 * Determines whether a unit or package has an active discount via explicit flag,
 * positive discount percentage, or an original price strictly higher than current price.
 */
export function hasItemDiscount(item?: IPricedCatalogItem | null): boolean {
  if (!item) return false;
  const orig = item.original_price_egp ?? item.originalPriceEgp ?? 0;
  const price = item.price_egp ?? item.priceEgp ?? 0;
  const pct = item.discount_percentage ?? item.discountPercentage ?? 0;
  return !!(
    item.is_discounted ||
    item.isDiscounted ||
    (orig > 0 && orig > price) ||
    pct > 0
  );
}

/**
 * Returns the rounded discount percentage (0..100).
 * Prefers explicit percentage fields and falls back to deriving from original vs. current price.
 */
export function getItemDiscountPercentage(item?: IPricedCatalogItem | null): number {
  if (!item) return 0;
  if (item.discount_percentage && item.discount_percentage > 0) {
    return item.discount_percentage;
  }
  if (item.discountPercentage && item.discountPercentage > 0) {
    return item.discountPercentage;
  }
  const orig = item.original_price_egp ?? item.originalPriceEgp ?? 0;
  const price = item.price_egp ?? item.priceEgp ?? 0;
  if (orig > 0 && orig > price) {
    return Math.round(((orig - price) / orig) * 100);
  }
  return 0;
}

/**
 * Returns the pre-discount original price in EGP.
 * Falls back to reconstructing original price from current price and discount percentage (< 100%).
 */
export function getItemOriginalPriceEgp(item?: IPricedCatalogItem | null): number {
  if (!item) return 0;
  const orig = item.original_price_egp ?? item.originalPriceEgp;
  if (orig && orig > 0) return orig;
  const price = item.price_egp ?? item.priceEgp ?? 0;
  const pct = item.discount_percentage ?? item.discountPercentage ?? 0;
  if (price > 0 && pct > 0 && pct < 100) {
    return Math.round(price / (1 - pct / 100));
  }
  return 0;
}
