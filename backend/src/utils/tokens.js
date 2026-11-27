import crypto from "node:crypto";
import {
  ACCESS_TOKEN_SECRET,
  REFRESH_TOKEN_SECRET,
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL,
} from "../config/env.js";

function base64urlEncode(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64urlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(`${padded}${"=".repeat(padLength)}`, "base64").toString("utf8");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function sign(payload, secret, expiresInSeconds) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + expiresInSeconds };

  const headerSegment = base64urlEncode(JSON.stringify(header));
  const payloadSegment = base64urlEncode(JSON.stringify(fullPayload));
  const data = `${headerSegment}.${payloadSegment}`;

  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  return `${data}.${signature}`;
}

function verify(token, secret) {
  if (!token || typeof token !== "string") {
    throw new Error("Invalid token format");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid token structure");
  }

  const [headerSegment, payloadSegment, signature] = parts;
  if (!headerSegment || !payloadSegment || !signature) {
    throw new Error("Missing token segments");
  }

  // Verify header algorithm
  try {
    const header = JSON.parse(base64urlDecode(headerSegment));
    if (header.alg !== "HS256" || header.typ !== "JWT") {
      throw new Error("Unsupported token algorithm or type");
    }
  } catch {
    throw new Error("Invalid token header");
  }

  const data = `${headerSegment}.${payloadSegment}`;
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  // Constant-time comparison to prevent timing attacks
  const signatureBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSignature);
  if (signatureBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(signatureBuf, expectedBuf)) {
    throw new Error("Invalid signature");
  }

  let payload;
  try {
    payload = JSON.parse(base64urlDecode(payloadSegment));
  } catch {
    throw new Error("Invalid token payload");
  }

  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= now) {
    throw new Error("Token expired");
  }

  return payload;
}

export function issueTokens(user, overrides = {}) {
  const userId = String(user.id || user._id?.toString?.() || "");
  const role = user.role || "customer";
  const email = user.email || "";

  const accessSecret = overrides.accessSecret || ACCESS_TOKEN_SECRET;
  const refreshSecret = overrides.refreshSecret || REFRESH_TOKEN_SECRET;
  const accessTtl = overrides.accessTtl || ACCESS_TOKEN_TTL;
  const refreshTtl = overrides.refreshTtl || REFRESH_TOKEN_TTL;

  const accessToken = sign(
    {
      sub: userId,
      userId,
      role,
      email,
    },
    accessSecret,
    accessTtl
  );

  const refreshToken = sign(
    {
      sub: userId,
      userId,
      role,
      email,
      jti: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex"),
    },
    refreshSecret,
    refreshTtl
  );

  return {
    accessToken,
    refreshToken,
    expiresIn: accessTtl,
  };
}

export function verifyAccessToken(token, secret = ACCESS_TOKEN_SECRET) {
  return verify(token, secret);
}

export function verifyRefreshToken(token, secret = REFRESH_TOKEN_SECRET) {
  return verify(token, secret);
}
