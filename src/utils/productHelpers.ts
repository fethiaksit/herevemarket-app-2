import { Platform, Vibration } from "react-native";
import { ProductDto } from "../services/api/products";
import { getEffectivePrice } from "./getEffectivePrice";

export function triggerHaptic(type: "light" | "medium" | "success" = "light") {
  try {
    if (Platform.OS === "android") {
      Vibration.vibrate(type === "light" ? 10 : 20);
    }
  } catch {
    // Ignore haptic error on unsupported devices
  }
}

/**
 * Extracts unit/weight/volume label from product name if present (e.g. "1L", "1.5L", "850gr", "450G", "1kg", "36'lı 45gr").
 */
export function extractUnitFromName(name: string): string | null {
  if (!name) return null;
  const match = name.match(
    /\b(\d+\s*['’]?(?:l[ıiuü]|li)\s*\d+(?:[.,]\d+)?\s*(?:gr|g|kg|ml|lt|l|cl|adet)|\d+(?:[.,]\d+)?\s*(?:gr|g|kg|ml|lt|l|cl|adet|li|lü|lı|lu))\b/i
  );
  if (!match) return null;
  return match[1].trim();
}

/**
 * Returns real campaign status & discount percentage based strictly on backend product pricing.
 * Never fabricates discounts, countdowns, or stock numbers.
 */
export function getProductPricingMeta(product: Pick<ProductDto, "price" | "saleEnabled" | "salePrice" | "isCampaign" | "isDiscounted">) {
  const originalPrice = Number(product.price) || 0;
  const effectivePrice = getEffectivePrice(product);
  const hasPriceDiscount = originalPrice > 0 && effectivePrice > 0 && effectivePrice < originalPrice;
  const discountAmount = hasPriceDiscount ? Number((originalPrice - effectivePrice).toFixed(2)) : 0;
  const discountPercent = hasPriceDiscount ? Math.round(((originalPrice - effectivePrice) / originalPrice) * 100) : 0;
  const isCampaignProduct = Boolean(hasPriceDiscount || product.isCampaign || product.isDiscounted);

  return {
    originalPrice,
    effectivePrice,
    hasPriceDiscount,
    discountAmount,
    discountPercent,
    isCampaignProduct,
  };
}
