import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { APP_ENV, getEnvScopedStorageKey } from "../../config/env";

const BASE_ACCESS_TOKEN_KEY = "herevemarket_access_token";
const BASE_REFRESH_TOKEN_KEY = "herevemarket_refresh_token";

const ACCESS_TOKEN_KEY = getEnvScopedStorageKey(BASE_ACCESS_TOKEN_KEY);
const REFRESH_TOKEN_KEY = getEnvScopedStorageKey(BASE_REFRESH_TOKEN_KEY);

/**
 * Legacy keys that may have been written to unencrypted AsyncStorage in earlier versions.
 * These are strictly purged without touching cart, settings, or other non-auth data.
 */
const LEGACY_ASYNC_TOKEN_KEYS = [
  "herevemarket_access_token",
  "herevemarket_refresh_token",
  "herevemarket_access_token_development",
  "herevemarket_refresh_token_development",
  "herevemarket_access_token_staging",
  "herevemarket_refresh_token_staging",
  "herevemarket_access_token_production",
  "herevemarket_refresh_token_production",
  "@auth_token",
  "@refresh_token",
  "userToken",
  "authToken",
  "accessToken",
  "refreshToken",
];

// Fallback in-memory store for environments where SecureStore is unavailable (e.g., SSR, web tests).
// Tokens are NEVER stored on disk or in unencrypted AsyncStorage.
const memoryTokenStore = new Map<string, string>();

async function isSecureStoreAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Target-purges legacy token keys from unencrypted AsyncStorage.
 * Cart items (@cart_items), user addresses, and other non-credential keys are strictly preserved.
 */
export async function purgeLegacyAsyncTokenStorage(): Promise<string[]> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const keysToRemove = allKeys.filter((key) => {
      // Guard against deleting cart or favorite data
      const lower = key.toLowerCase();
      if (lower.includes("cart") || lower.includes("favorite")) return false;
      return LEGACY_ASYNC_TOKEN_KEYS.includes(key);
    });

    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
    }
    return keysToRemove;
  } catch {
    return [];
  }
}

async function secureGet(key: string, legacyFallbackKey?: string): Promise<string | null> {
  const available = await isSecureStoreAvailable();
  if (available) {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (value) {
        return value;
      }
      // In production only, seamlessly migrate an existing unscoped SecureStore token once
      if (APP_ENV === "production" && legacyFallbackKey && legacyFallbackKey !== key) {
        const legacyVal = await SecureStore.getItemAsync(legacyFallbackKey);
        if (legacyVal) {
          await SecureStore.setItemAsync(key, legacyVal);
          await SecureStore.deleteItemAsync(legacyFallbackKey).catch(() => {});
          return legacyVal;
        }
      }
      return null;
    } catch (error) {
      console.warn(`[TokenStorage] Error reading ${key} from SecureStore:`, error);
      return null;
    }
  }

  // Fallback to volatile in-memory storage only (NEVER AsyncStorage)
  return memoryTokenStore.get(key) ?? null;
}

async function secureSet(key: string, value: string): Promise<void> {
  // Purge any legacy unencrypted copy whenever setting a token
  await purgeLegacyAsyncTokenStorage().catch(() => {});

  const available = await isSecureStoreAvailable();
  if (available) {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch (error) {
      console.error(`[TokenStorage] Failed to persist ${key} to SecureStore:`, error);
      // Fallback to memory session if SecureStore hardware error occurs
      memoryTokenStore.set(key, value);
      return;
    }
  }

  // Memory-only session when SecureStore is not supported on this platform
  console.warn(
    "[TokenStorage] SecureStore is not available on this platform. " +
      "Session will be kept in volatile memory only and will not persist after app close."
  );
  memoryTokenStore.set(key, value);
}

async function secureDelete(key: string, legacyKey?: string): Promise<void> {
  // Clear volatile memory
  memoryTokenStore.delete(key);
  if (legacyKey) {
    memoryTokenStore.delete(legacyKey);
  }

  // Clear SecureStore
  const available = await isSecureStoreAvailable();
  if (available) {
    try {
      await SecureStore.deleteItemAsync(key);
      if (legacyKey && legacyKey !== key) {
        await SecureStore.deleteItemAsync(legacyKey);
      }
    } catch {
      // Ignore individual delete error
    }
  }

  // Also ensure no trace exists in legacy AsyncStorage
  await purgeLegacyAsyncTokenStorage().catch(() => {});
}

export const tokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return secureGet(ACCESS_TOKEN_KEY, BASE_ACCESS_TOKEN_KEY);
  },

  async setAccessToken(token: string): Promise<void> {
    await secureSet(ACCESS_TOKEN_KEY, token);
  },

  async getRefreshToken(): Promise<string | null> {
    return secureGet(REFRESH_TOKEN_KEY, BASE_REFRESH_TOKEN_KEY);
  },

  async setRefreshToken(token: string): Promise<void> {
    await secureSet(REFRESH_TOKEN_KEY, token);
  },

  async setTokens(accessToken: string, refreshToken?: string): Promise<void> {
    await secureSet(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) {
      await secureSet(REFRESH_TOKEN_KEY, refreshToken);
    }
  },

  async clear(): Promise<void> {
    await secureDelete(ACCESS_TOKEN_KEY, BASE_ACCESS_TOKEN_KEY);
    await secureDelete(REFRESH_TOKEN_KEY, BASE_REFRESH_TOKEN_KEY);
  },

  // Helper for test assertions and explicit device sanitization
  _getMemoryStore(): Map<string, string> {
    return memoryTokenStore;
  },
};
