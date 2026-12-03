import type { Product } from "../types.ts";

export function getEffectivePrice(
  product:
    | (Pick<Product, "price" | "saleEnabled" | "salePrice"> & { effectivePrice?: number })
    | null
    | undefined
) {
  const price = Number(product?.price ?? 0);
  const eff = Number(product?.effectivePrice ?? 0);
  if (eff > 0 && eff < price) {
    return eff;
  }
  const saleEnabled = Boolean(product?.saleEnabled);
  const salePrice = Number(product?.salePrice ?? 0);

  if (saleEnabled && salePrice > 0 && salePrice < price) {
    return salePrice;
  }

  return price;
}
