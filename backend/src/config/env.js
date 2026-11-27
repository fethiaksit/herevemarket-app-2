import dotenv from "dotenv";

dotenv.config();

const rawEnv = (process.env.APP_ENV || process.env.NODE_ENV || "development").toLowerCase();
export const APP_ENV =
  rawEnv === "production"
    ? "production"
    : rawEnv === "staging"
    ? "staging"
    : rawEnv === "test"
    ? "test"
    : "development";

export const IS_PROD = APP_ENV === "production";
export const IS_STAGING = APP_ENV === "staging";
export const IS_DEV = APP_ENV === "development";
export const IS_TEST = APP_ENV === "test";

export const PORT = Number(process.env.PORT || 8080);
export const DB_NAME = process.env.DB_NAME || (IS_TEST ? "herevemarket_test" : "herevemarket");

// Development fallback URI (isolated local database)
const DEFAULT_LOCAL_MONGO = "mongodb://127.0.0.1:27017/herevemarket_dev";
export const MONGO_URI = process.env.MONGO_URI || (IS_TEST ? "mongodb://127.0.0.1:27017/herevemarket_test" : DEFAULT_LOCAL_MONGO);

export const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || (IS_PROD ? "" : "dev-access-secret-only-for-local-testing-32b");
export const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || (IS_PROD ? "" : "dev-refresh-secret-only-for-local-testing-32b");

export const ACCESS_TOKEN_TTL = Number(process.env.ACCESS_TOKEN_TTL || 15 * 60); // 15 minutes in seconds
export const REFRESH_TOKEN_TTL = Number(process.env.REFRESH_TOKEN_TTL || 7 * 24 * 60 * 60); // 7 days in seconds

export const CORS_ALLOWED_ORIGINS = process.env.CORS_ALLOWED_ORIGINS
  ? process.env.CORS_ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
  : ["http://localhost:3000", "http://localhost:8081", "https://herevemarket.com", "https://siparisler.herevemarket.com"];

export const RATE_LIMITS = {
  guestOrderWindowMs: Number(process.env.GUEST_ORDER_RATE_LIMIT_WINDOW_MS || 10 * 60 * 1000),
  guestOrderMax: Number(process.env.GUEST_ORDER_RATE_LIMIT_MAX || 10),
  authWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  authMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 15),
  refreshMax: Number(process.env.REFRESH_RATE_LIMIT_MAX || 30),
};

// Security Validations
export function validateEnvironment() {
  if (IS_PROD) {
    if (!process.env.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET === "dev-access-secret-only-for-local-testing-32b") {
      throw new Error("FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET must be set to a secure random value in production.");
    }
    if (!process.env.REFRESH_TOKEN_SECRET || process.env.REFRESH_TOKEN_SECRET === "dev-refresh-secret-only-for-local-testing-32b") {
      throw new Error("FATAL SECURITY ERROR: REFRESH_TOKEN_SECRET must be set to a secure random value in production.");
    }
    if (!process.env.MONGO_URI) {
      throw new Error("FATAL SECURITY ERROR: MONGO_URI must be explicitly configured in production.");
    }
  }

  // Prevent dev/staging/test from accidentally pointing to production database
  if (!IS_PROD && MONGO_URI) {
    const isProdCluster = MONGO_URI.includes("herevemarket.wtveln1.mongodb.net") || MONGO_URI.toLowerCase().includes("prod");
    if (isProdCluster && !process.env.ALLOW_PROD_DB_IN_NON_PROD) {
      throw new Error("FATAL SECURITY GUARD: Non-production environment is blocked from connecting to production database cluster.");
    }
  }
}
