import Constants from "expo-constants";
import { Platform } from "react-native";

export type AppEnvironment = "development" | "staging" | "production";

/**
 * Resolves the default local development API base URL by platform:
 * - iOS Simulator (and macOS/web): http://127.0.0.1:8080
 * - Android Emulator: http://10.0.2.2:8080
 * - Physical Device: override via EXPO_PUBLIC_API_BASE_URL=http://<MAC_LAN_IP>:8080
 */
function getDefaultDevelopmentBaseUrl(): string {
  if (Platform.OS === "android") {
    return "http://10.0.2.2:8080";
  }
  return "http://127.0.0.1:8080";
}

const defaultBaseUrls: Record<AppEnvironment, string> = {
  development: getDefaultDevelopmentBaseUrl(),
  staging: "https://api.herevemarket.com/staging",
  production: "https://api.herevemarket.com",
};

function isStagingApiUrl(url: string): boolean {
  const lower = url.toLowerCase().replace(/\/+$/, "");
  return (
    lower.includes("staging.api.herevemarket.com") ||
    lower.endsWith("api.herevemarket.com/staging") ||
    lower.includes("api.herevemarket.com/staging/")
  );
}

function isProductionApiUrl(url: string): boolean {
  const lower = url.toLowerCase().replace(/\/+$/, "");
  return lower.includes("api.herevemarket.com") && !isStagingApiUrl(lower);
}

const extra = (Constants.expoConfig?.extra ?? {}) as {
  stage?: AppEnvironment;
  apiBaseUrls?: Partial<Record<AppEnvironment, string>>;
};

const rawAppEnv = process.env.EXPO_PUBLIC_APP_ENV?.trim() || extra.stage || "development";
export const APP_ENV: AppEnvironment =
  rawAppEnv === "production"
    ? "production"
    : rawAppEnv === "staging"
    ? "staging"
    : "development";

const envBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const configuredBaseUrl =
  envBaseUrl && envBaseUrl.length > 0
    ? envBaseUrl
    : extra.apiBaseUrls?.[APP_ENV] || defaultBaseUrls[APP_ENV];

if (!configuredBaseUrl) {
  throw new Error(`[Env] Missing API base URL configuration for environment "${APP_ENV}".`);
}

// Security: Enforce HTTPS for staging and production environments
if ((APP_ENV === "production" || APP_ENV === "staging") && !configuredBaseUrl.startsWith("https://")) {
  throw new Error(`[Env Security] ${APP_ENV} environment requires HTTPS URL. Received: ${configuredBaseUrl}`);
}

// Security: Prevent non-production (development & staging) environments from accidentally targeting live production API
if (
  APP_ENV !== "production" &&
  isProductionApiUrl(configuredBaseUrl) &&
  process.env.EXPO_PUBLIC_ALLOW_PROD_IN_DEV !== "true"
) {
  throw new Error(
    `[Env Security] ${APP_ENV} environment is blocked from targeting production API (${configuredBaseUrl}). ` +
      `Use staging (https://api.herevemarket.com/staging) or local Go backend.`
  );
}

export const API_BASE_URL = configuredBaseUrl.endsWith("/")
  ? configuredBaseUrl.slice(0, -1)
  : configuredBaseUrl;

export const IS_DEV = APP_ENV === "development";
export const IS_STAGING = APP_ENV === "staging";
export const IS_PROD = APP_ENV === "production";

/**
 * Returns an environment-scoped storage key so tokens, cart, and local caches
 * never bleed across development, staging, and production environments.
 */
export function getEnvScopedStorageKey(baseKey: string): string {
  return `${baseKey}_${APP_ENV}`;
}
