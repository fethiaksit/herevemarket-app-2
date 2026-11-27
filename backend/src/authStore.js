import bcrypt from "bcryptjs";
import crypto from "crypto";
import mongoose from "mongoose";
import { User } from "./models/user.js";
import { RefreshToken } from "./models/refreshToken.js";
import { hashToken } from "./utils/tokens.js";
import { APP_ENV, IS_TEST } from "./config/env.js";

// In-memory test store isolated STRICTLY for unit tests (APP_ENV === 'test')
const testUsers = new Map();
const testRefreshTokens = new Map();

function assertDatabaseAvailable() {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (APP_ENV === "test") {
    return; // allow mock test store only in explicit test mode
  }
  const dbError = new Error("Veritabanı servisine ulaşılamıyor (Database service unavailable).");
  dbError.status = 503;
  dbError.code = "DATABASE_UNAVAILABLE";
  throw dbError;
}

export function __resetTestAuthStore() {
  if (!IS_TEST) {
    throw new Error("__resetTestAuthStore can only be called in test environment");
  }
  testUsers.clear();
  testRefreshTokens.clear();
}

export function __seedTestUser(user) {
  if (!IS_TEST) {
    throw new Error("__seedTestUser can only be called in test environment");
  }
  const normalizedEmail = (user.email || "").toLowerCase().trim();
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

  assertDatabaseAvailable();

  if (mongoose.connection.readyState === 1) {
    return await User.findOne({ email: normalized });
  }

  // Only reached in test mode
  return testUsers.get(normalized) || null;
}

export async function findUserById(id) {
  if (!id) return null;
  const strId = String(id);

  assertDatabaseAvailable();

  if (mongoose.connection.readyState === 1) {
    return await User.findById(strId);
  }

  // Only reached in test mode
  for (const u of testUsers.values()) {
    if (String(u.id) === strId || String(u._id) === strId) return u;
  }
  return null;
}

export async function createUser({ name, email, password, role = "customer", phone = "" }) {
  assertDatabaseAvailable();

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);

  if (mongoose.connection.readyState === 1) {
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "customer", // never allow client to escalate to admin
      phone: phone.trim(),
      addresses: [],
    });
    return user;
  }

  // Isolated test store fallback
  const newId = `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const user = {
    id: newId,
    _id: newId,
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "customer",
    phone: phone.trim(),
    addresses: [],
    favorites: [],
  };
  testUsers.set(normalizedEmail, user);
  return user;
}

export async function verifyUserPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

export async function storeRefreshToken(userId, rawToken, expiresAt, familyId = null) {
  assertDatabaseAvailable();

  const tokenH = hashToken(rawToken);
  const famId = familyId || `fam-${crypto.randomBytes(16).toString("hex")}`;

  if (mongoose.connection.readyState === 1) {
    return await RefreshToken.create({
      userId: String(userId),
      tokenHash: tokenH,
      familyId: famId,
      expiresAt,
      revoked: false,
    });
  }

  // Test mode only
  testRefreshTokens.set(tokenH, {
    userId: String(userId),
    tokenHash: tokenH,
    familyId: famId,
    expiresAt,
    revoked: false,
  });
  return { familyId: famId };
}

/**
 * Atomically consumes an active, unexpired refresh token and replaces it with a new one.
 * Prevents race condition reuse between concurrent requests.
 * Detects token reuse attack if a previously revoked token is submitted.
 */
export async function atomicRotateRefreshToken(oldRawToken, newRawToken, newExpiresAt) {
  assertDatabaseAvailable();

  const oldHash = hashToken(oldRawToken);
  const newHash = hashToken(newRawToken);

  if (mongoose.connection.readyState === 1) {
    let session = null;
    try {
      session = await mongoose.startSession();
    } catch {
      // standalone mongo without replica set
    }

    if (session) {
      try {
        let result = null;
        await session.withTransaction(async () => {
          const now = new Date();
          const consumedToken = await RefreshToken.findOneAndUpdate(
            {
              tokenHash: oldHash,
              revoked: false,
              expiresAt: { $gt: now },
            },
            {
              $set: {
                revoked: true,
                revokedAt: now,
                replacedByTokenHash: newHash,
              },
            },
            { new: false, session }
          );

          if (!consumedToken) {
            const existing = await RefreshToken.findOne({ tokenHash: oldHash }).session(session);
            if (!existing) {
              result = { error: "TOKEN_NOT_FOUND", status: 401 };
              return;
            }
            if (existing.revoked) {
              await RefreshToken.updateMany(
                { userId: existing.userId },
                { $set: { revoked: true, revokedAt: new Date() } },
                { session }
              );
              result = { error: "TOKEN_REUSE_DETECTED", status: 401, reuseDetected: true };
              return;
            }
            if (existing.expiresAt <= now) {
              result = { error: "TOKEN_EXPIRED", status: 401 };
              return;
            }
            result = { error: "TOKEN_INVALID", status: 401 };
            return;
          }

          const familyId = consumedToken.familyId || `fam-${crypto.randomBytes(16).toString("hex")}`;
          await RefreshToken.create(
            [
              {
                userId: consumedToken.userId,
                tokenHash: newHash,
                familyId,
                expiresAt: newExpiresAt,
                revoked: false,
              },
            ],
            { session }
          );

          result = { success: true, userId: consumedToken.userId, familyId };
        });

        return result;
      } finally {
        await session.endSession();
      }
    }

    // Fallback when sessions not available
    const now = new Date();
    const consumedToken = await RefreshToken.findOneAndUpdate(
      {
        tokenHash: oldHash,
        revoked: false,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          revoked: true,
          revokedAt: now,
          replacedByTokenHash: newHash,
        },
      },
      { new: false }
    );

    if (!consumedToken) {
      const existing = await RefreshToken.findOne({ tokenHash: oldHash });
      if (!existing) return { error: "TOKEN_NOT_FOUND", status: 401 };
      if (existing.revoked) {
        await RefreshToken.updateMany(
          { userId: existing.userId },
          { $set: { revoked: true, revokedAt: new Date() } }
        );
        return { error: "TOKEN_REUSE_DETECTED", status: 401, reuseDetected: true };
      }
      if (existing.expiresAt <= now) return { error: "TOKEN_EXPIRED", status: 401 };
      return { error: "TOKEN_INVALID", status: 401 };
    }

    const familyId = consumedToken.familyId || `fam-${crypto.randomBytes(16).toString("hex")}`;
    await RefreshToken.create({
      userId: consumedToken.userId,
      tokenHash: newHash,
      familyId,
      expiresAt: newExpiresAt,
      revoked: false,
    });

    return { success: true, userId: consumedToken.userId, familyId };
  }

  // In-memory test store logic for unit tests without database
  const record = testRefreshTokens.get(oldHash);
  if (!record) {
    return { error: "TOKEN_NOT_FOUND", status: 401 };
  }
  if (record.revoked) {
    // Invalidate all tokens for user in test store
    for (const r of testRefreshTokens.values()) {
      if (r.userId === record.userId) r.revoked = true;
    }
    return { error: "TOKEN_REUSE_DETECTED", status: 401, reuseDetected: true };
  }
  if (record.expiresAt && record.expiresAt <= new Date()) {
    return { error: "TOKEN_EXPIRED", status: 401 };
  }

  // Atomically mark old revoked
  record.revoked = true;
  record.revokedAt = new Date();
  record.replacedByTokenHash = newHash;

  // Insert new
  const familyId = record.familyId || `fam-${Date.now()}`;
  testRefreshTokens.set(newHash, {
    userId: record.userId,
    tokenHash: newHash,
    familyId,
    expiresAt: newExpiresAt,
    revoked: false,
  });

  return { success: true, userId: record.userId, familyId };
}

export async function getRefreshTokenRecord(rawToken) {
  assertDatabaseAvailable();

  const tokenH = hashToken(rawToken);

  if (mongoose.connection.readyState === 1) {
    return await RefreshToken.findOne({ tokenHash: tokenH });
  }

  return testRefreshTokens.get(tokenH) || null;
}

export async function revokeRefreshToken(rawToken) {
  assertDatabaseAvailable();

  const tokenH = hashToken(rawToken);

  if (mongoose.connection.readyState === 1) {
    await RefreshToken.updateOne(
      { tokenHash: tokenH },
      { $set: { revoked: true, revokedAt: new Date() } }
    );
    return;
  }

  if (testRefreshTokens.has(tokenH)) {
    const rec = testRefreshTokens.get(tokenH);
    rec.revoked = true;
    rec.revokedAt = new Date();
  }
}

export async function revokeAllUserRefreshTokens(userId) {
  assertDatabaseAvailable();

  const strUserId = String(userId);

  if (mongoose.connection.readyState === 1) {
    await RefreshToken.updateMany(
      { userId: strUserId },
      { $set: { revoked: true, revokedAt: new Date() } }
    );
    return;
  }

  for (const rec of testRefreshTokens.values()) {
    if (rec.userId === strUserId) {
      rec.revoked = true;
      rec.revokedAt = new Date();
    }
  }
}
