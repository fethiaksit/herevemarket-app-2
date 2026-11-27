import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const ACCESS_TOKEN_KEY = "herevemarket_access_token";
const REFRESH_TOKEN_KEY = "herevemarket_refresh_token";

async function isSecureStoreAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

async function secureGet(key: string): Promise<string | null> {
  try {
    if (await isSecureStoreAvailable()) {
      return await SecureStore.getItemAsync(key);
    }
  } catch {
    // Fallback if secure store has issues on this device/runtime
  }
  return AsyncStorage.getItem(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  try {
    if (await isSecureStoreAvailable()) {
      await SecureStore.setItemAsync(key, value);
      // Clean up any legacy value from AsyncStorage for security
      await AsyncStorage.removeItem(key).catch(() => {});
      return;
    }
  } catch {
    // Fallback to AsyncStorage
  }
  await AsyncStorage.setItem(key, value);
}

async function secureDelete(key: string): Promise<void> {
  try {
    if (await isSecureStoreAvailable()) {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // Ignore error
  }
  await AsyncStorage.removeItem(key).catch(() => {});
}

export const tokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return secureGet(ACCESS_TOKEN_KEY);
  },

  async setAccessToken(token: string): Promise<void> {
    await secureSet(ACCESS_TOKEN_KEY, token);
  },

  async getRefreshToken(): Promise<string | null> {
    return secureGet(REFRESH_TOKEN_KEY);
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
    await secureDelete(ACCESS_TOKEN_KEY);
    await secureDelete(REFRESH_TOKEN_KEY);
  },
};
