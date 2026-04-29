export type PropertyPricingRules = Record<string, number>;

export const INFINITE_AREA = 999999;

export function isInfiniteArea(value: number | null | undefined): boolean {
  return value == null || value >= INFINITE_AREA;
}

export function formatAreaLimit(value: number | null | undefined): string {
  return isInfiniteArea(value) ? "Unlimited" : String(value);
}

export type PropertyPriceBreakdownItem = {
  tier: string;
  area: number;
  price: number;
  basePrice: number;
  discountRate: number;
};

export type PropertyPriceResult = {
  totalPrice: number;
  breakdown: PropertyPriceBreakdownItem[];
};

export type PropertyPriceOptions = {
  minArea?: number;
  maxArea?: number | null;
};

export function calculatePropertyPrice(
  totalArea: number,
  basePrice: number,
  rules: PropertyPricingRules,
  options: PropertyPriceOptions = {},
): PropertyPriceResult {
  if (!Number.isFinite(totalArea) || totalArea < 0) {
    throw new Error("Total area must be a non-negative number.");
  }

  if (!Number.isFinite(basePrice) || basePrice < 0) {
    throw new Error("Base price must be a non-negative number.");
  }

  const minArea = options.minArea ?? 0;
  const maxArea = options.maxArea ?? null;
  const hasInfiniteMax = isInfiniteArea(maxArea);
  const finiteMaxArea = hasInfiniteMax ? null : maxArea;

  if (!Number.isFinite(minArea) || minArea < 0) {
    throw new Error("Min area must be greater than or equal to 0.");
  }

  if (finiteMaxArea != null && (!Number.isFinite(finiteMaxArea) || finiteMaxArea < minArea)) {
    throw new Error("Max area must be greater than min area.");
  }

  if (totalArea < minArea) {
    throw new Error(`Input area is below the minimum area of ${minArea} sqm.`);
  }

  if (finiteMaxArea != null && totalArea > finiteMaxArea) {
    throw new Error(`Input area exceeds the maximum area of ${finiteMaxArea} sqm.`);
  }

  const sortedRules = Object.entries(rules)
    .map(([limit, discountRate]) => ({
      limit: Number(limit),
      discountRate: Number(discountRate),
    }))
    .sort((a, b) => a.limit - b.limit);

  if (sortedRules.length === 0) {
    throw new Error("At least one pricing rule is required.");
  }

  for (const { limit, discountRate } of sortedRules) {
    if (!Number.isFinite(limit) || limit <= 0) {
      throw new Error("Rule limits must be positive numbers.");
    }

    if (finiteMaxArea != null && limit > finiteMaxArea) {
      throw new Error("Rule thresholds must not exceed max area.");
    }

    if (!Number.isFinite(discountRate) || discountRate < 0 || discountRate > 1) {
      throw new Error("Discount rates must be between 0 and 1.");
    }
  }

  let previousLimit = 0;
  let totalPrice = 0;
  const breakdown: PropertyPriceBreakdownItem[] = [];

  for (const { limit, discountRate } of sortedRules) {
    if (totalArea <= previousLimit) break;

    const segmentEnd = isInfiniteArea(limit) ? totalArea : Math.min(totalArea, limit);
    const segmentSize = Math.max(0, segmentEnd - previousLimit);

    if (segmentSize > 0) {
      const price = segmentSize * basePrice * (1 - discountRate);
      totalPrice += price;
      breakdown.push({
        tier: `${previousLimit}-${segmentEnd}`,
        area: segmentSize,
        price,
        basePrice,
        discountRate,
      });
    }

    if (isInfiniteArea(limit)) {
      previousLimit = segmentEnd;
      break;
    }
    previousLimit = limit;
  }

  const highestRule = sortedRules[sortedRules.length - 1];

  if (totalArea > previousLimit) {
    const segmentSize = totalArea - previousLimit;
    const price = segmentSize * basePrice * (1 - highestRule.discountRate);
    totalPrice += price;
    breakdown.push({
      tier: `${previousLimit}-${totalArea}`,
      area: segmentSize,
      price,
      basePrice,
      discountRate: highestRule.discountRate,
    });
  }

  return { totalPrice, breakdown };
}
