import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

/**
 * Görev 00.05 - Kart Bilgilerinin Güvenliği
 * Device-side purge of legacy or insecurely stored raw credit card data.
 * Safely targets ONLY card-related keys without deleting user tokens, addresses, or cart items.
 */
export async function sanitizeCardStorage(): Promise<{ purgedKeys: string[] }> {
  const purgedKeys: string[] = [];

  // 1. AsyncStorage sanitization
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    // Match card, credit_card, cvv, expiry but NEVER cart!
    const cardKeyPattern = /(^|[_.-])(card|cards|credit_?card|cvv|card_?number|expiry)([_.-]|$)/i;

    const keysToRemove = allKeys.filter((key) => {
      // Guard against removing cart data
      if (key.toLowerCase().includes("cart")) return false;
      return cardKeyPattern.test(key);
    });

    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
      purgedKeys.push(...keysToRemove);
      console.log("[Security] Purged insecure card keys from AsyncStorage:", keysToRemove);
    }
  } catch (error) {
    console.warn("[Security] Error inspecting AsyncStorage for legacy card data:", error);
  }

  // 2. SecureStore sanitization of known legacy keys
  try {
    const isAvailable = await SecureStore.isAvailableAsync().catch(() => false);
    if (isAvailable) {
      const knownCardKeys = [
        "card",
        "cards",
        "user_cards",
        "saved_cards",
        "card_number",
        "card_cvv",
        "cvv",
        "card_expiry",
      ];

      for (const key of knownCardKeys) {
        try {
          const exists = await SecureStore.getItemAsync(key);
          if (exists) {
            await SecureStore.deleteItemAsync(key);
            purgedKeys.push(`secure:${key}`);
            console.log(`[Security] Purged legacy card key from SecureStore: ${key}`);
          }
        } catch {
          // Ignore individual key errors
        }
      }
    }
  } catch (error) {
    console.warn("[Security] Error inspecting SecureStore for legacy card data:", error);
  }

  return { purgedKeys };
}
