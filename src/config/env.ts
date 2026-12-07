import Constants from "expo-constants";

type Stage = "development" | "staging" | "production";

const defaultBaseUrls = {
  development: "http://localhost:8080",
  staging: "https://api.herevemarket.com/staging",
  production: "https://api.herevemarket.com",
};

const extra = (Constants.expoConfig?.extra ?? {}) as {
  stage?: Stage;
  apiBaseUrls?: Partial<Record<Stage, string>>;
};

const stage = (process.env.EXPO_PUBLIC_APP_ENV || extra.stage || "development") as Stage;
if (!["development", "staging", "production"].includes(stage)) throw new Error("Geçersiz uygulama ortamı.");
const baseUrls = { ...defaultBaseUrls, ...(extra.apiBaseUrls ?? {}) };

const envBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const configuredBaseUrl = envBaseUrl && envBaseUrl.length > 0 ? envBaseUrl : baseUrls[stage];

export const API_BASE_URL = configuredBaseUrl.endsWith("/")
  ? configuredBaseUrl.slice(0, -1)
  : configuredBaseUrl;
