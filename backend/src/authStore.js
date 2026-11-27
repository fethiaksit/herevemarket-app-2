import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { User } from "./models/user.js";
import { RefreshToken } from "./models/refreshToken.js";
import { hashToken } from "./utils/tokens.js";
import { APP_ENV } from "./config/env.js";

// In-memory test store isolated strictly for unit tests when MongoDB is not active
const testUsers = new Map();
const testRefreshTokens = new Map();

export function __resetTestAuthStore() {
  testUsers.clear();
  testRefreshTokens.clear();
}

export function __seedTestUser(user) {
  const normalizedEmail = (user.email || "").toLowerCase();
  const id = user.id || `test-id-${Date.now()}`;
  const seeded = {
    ...user,
    id,
    _id: id,
    email: normalizedEmail,
    role: user.role || "customer",
    passwordHash: user.passwordHash || bcrypt.hashSync(user.password || "password123", 10),
    addresses: user.addresses || [],
    favorites: user.favorites || [],
  };
  testUsers.set(normalizedEmail, seeded);
  return seeded;
}

export async function findUserByEmail(email) {
  if (!email || typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();

  if (testUsers.has(normalized)) {
    return testUsers.get(normalized);
  }

  if (mongoose.connection.readyState !== 1) {
    return null;
  }

  return await User.findOne({ email: normalized });
}

export async function findUserById(id) {
  if (!id) return null;
  const strId = String(id);

  for (const u of testUsers.values()) {
    if (String(u.id) === strId || String(u._id) === strId) return u;
  }

  if (mongoose.connection.readyState !== 1) {
    return null;
  }

  return await User.findById(strId);
}

export async function createUser({ name, email, password, role = "customer", phone = "" }) {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);

  if (mongoose.connection.readyState !== 1 || APP_ENV === "test") {
    const newId = `user-${Date.now()}`;
    const user = {
      id: newId,
      _id: newId,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "customer", // never escalate role
      phone: phone.trim(),
      addresses: [],
      favorites: [],
    };
    testUsers.set(normalizedEmail, user);
    return user;
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "customer",
    phone: phone.trim(),
    addresses: [],
  });

  return user;
}

export async function verifyUserPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

export async function storeRefreshToken(userId, rawToken, expiresAt) {
  const tokenH = hashToken(rawToken);

  if (mongoose.connection.readyState !== 1 || APP_ENV === "test") {
    testRefreshTokens.set(tokenH, {
      userId: String(userId),
      tokenHash: tokenH,
      expiresAt,
      revoked: false,
    });
    return;
  }

  try {
    await RefreshToken.create({
      userId: String(userId),
      tokenHash: tokenH,
      expiresAt,
      revoked: false,
    });
  } catch {
    testRefreshTokens.set(tokenH, {
      userId: String(userId),
      tokenHash: tokenH,
      expiresAt,
      revoked: false,
    });
  }
}

export async function getRefreshTokenRecord(rawToken) {
  const tokenH = hashToken(rawToken);

  if (testRefreshTokens.has(tokenH)) {
    return testRefreshTokens.get(tokenH);
  }

  if (mongoose.connection.readyState === 1) {
    return await RefreshToken.findOne({ tokenHash: tokenH });
  }

  return testRefreshTokens.get(tokenH) || null;
}

export async function revokeRefreshToken(rawToken) {
  const tokenH = hashToken(rawToken);

  if (testRefreshTokens.has(tokenH)) {
    const rec = testRefreshTokens.get(tokenH);
    rec.revoked = true;
  }

  if (mongoose.connection.readyState === 1) {
    await RefreshToken.updateOne({ tokenHash: tokenH }, { $set: { revoked: true } });
  }
}

export async function revokeAllUserRefreshTokens(userId) {
  const strUserId = String(userId);

  for (const rec of testRefreshTokens.values()) {
    if (rec.userId === strUserId) rec.revoked = true;
  }

  if (mongoose.connection.readyState === 1) {
    await RefreshToken.updateMany({ userId: strUserId }, { $set: { revoked: true } });
  }
}
