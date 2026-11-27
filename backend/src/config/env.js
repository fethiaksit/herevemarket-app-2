import dotenv from "dotenv";

dotenv.config();

const isRunningTest =
  process.argv.some((arg) => arg.includes("test")) ||
  process.env.NODE_ENV === "test" ||
  process.env.APP_ENV === "test";

const rawEnv = (
  process.env.APP_ENV ||
  (isRunningTest ? "test" : process.env.NODE_ENV || "development")
)
  .trim()
  .toLowerCase();

const VALID_ENVS = ["development", "staging", "production", "test"];
if (!VALID_ENVS.includes(rawEnv)) {
  throw new Error(
    `FATAL CONFIG ERROR: Invalid APP_ENV '${rawEnv}'. Must be one of: ${VALID_ENVS.join(", ")}`
  );
}

export const APP_ENV = rawEnv;
export const IS_PROD = APP_ENV === "production";
export const IS_STAGING = APP_ENV === "staging";
export const IS_DEV = APP_ENV === "development";
export const IS_TEST = APP_ENV === "test";

export const PORT = Number(process.env.PORT || 8080);

// Environment-specific isolated database names
const DEFAULT_DB_NAMES = {
  development: "herevemarket_dev",
  staging: "herevemarket_staging",
  test: "herevemarket_test",
  production: "herevemarket_prod",
};

export const DB_NAME = process.env.DB_NAME || DEFAULT_DB_NAMES[APP_ENV];

// Isolated database connection URIs
const DEFAULT_LOCAL_MONGO = "mongodb://127.0.0.1:27017";
export const MONGO_URI =
  process.env.MONGO_URI ||
  `${DEFAULT_LOCAL_MONGO}/${DB_NAME}`;

// Secret keys
export const ACCESS_TOKEN_SECRET =
  process.env.ACCESS_TOKEN_SECRET ||
  (IS_PROD || IS_STAGING ? "" : "dev-access-secret-only-for-local-testing-32b");

export const REFRESH_TOKEN_SECRET =
  process.env.REFRESH_TOKEN_SECRET ||
  (IS_PROD || IS_STAGING ? "" : "dev-refresh-secret-only-for-local-testing-32b");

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

const INSECURE_DEFAULT_SECRETS = [
  "dev-access-secret-only-for-local-testing-32b",
  "dev-refresh-secret-only-for-local-testing-32b",
  "dev-jwt-secret",
  "supersecretkey",
  "secret",
  "jwt-secret",
];

// Security Validations
export function validateEnvironment() {
  // 1. Production and Staging Secret Security
  if (IS_PROD || IS_STAGING) {
    if (!process.env.ACCESS_TOKEN_SECRET || INSECURE_DEFAULT_SECRETS.includes(process.env.ACCESS_TOKEN_SECRET)) {
      throw new Error(`FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET must be set to a secure unique random value in ${APP_ENV}.`);
    }
    if (process.env.ACCESS_TOKEN_SECRET.length < 32) {
      throw new Error(`FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET must be at least 32 characters in ${APP_ENV}.`);
    }

    if (!process.env.REFRESH_TOKEN_SECRET || INSECURE_DEFAULT_SECRETS.includes(process.env.REFRESH_TOKEN_SECRET)) {
      throw new Error(`FATAL SECURITY ERROR: REFRESH_TOKEN_SECRET must be set to a secure unique random value in ${APP_ENV}.`);
    }
    if (process.env.REFRESH_TOKEN_SECRET.length < 32) {
      throw new Error(`FATAL SECURITY ERROR: REFRESH_TOKEN_SECRET must be at least 32 characters in ${APP_ENV}.`);
    }

    // Access and Refresh secrets MUST NEVER be identical
    if (process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
      throw new Error("FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must not be identical.");
    }

    if (!process.env.MONGO_URI) {
      throw new Error(`FATAL SECURITY ERROR: MONGO_URI must be explicitly configured in ${APP_ENV}.`);
    }
  }

  // 2. Strict Database Isolation: Non-production environments MUST NOT connect to production database
  if (!IS_PROD && MONGO_URI) {
    const lowerUri = MONGO_URI.toLowerCase();
    const isProdCluster =
      lowerUri.includes("prod") ||
      lowerUri.includes("herevemarket_prod") ||
      lowerUri.includes("production");

    if (isProdCluster) {
      throw new Error(
        `FATAL SECURITY GUARD: Non-production environment '${APP_ENV}' is strictly blocked from connecting to a production database.`
      );
    }
  }
}
