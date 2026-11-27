import Constants from "expo-constants";

export type AppEnvironment = "development" | "staging" | "production";

const defaultBaseUrls: Record<AppEnvironment, string> = {
  development: "http://10.0.2.2:8080",
  staging: "https://staging.api.herevemarket.com",
  production: "https://api.herevemarket.com",
};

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

export const API_BASE_URL = configuredBaseUrl.endsWith("/")
  ? configuredBaseUrl.slice(0, -1)
  : configuredBaseUrl;

export const IS_DEV = APP_ENV === "development";
export const IS_STAGING = APP_ENV === "staging";
export const IS_PROD = APP_ENV === "production";
