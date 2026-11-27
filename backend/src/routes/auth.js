import express from "express";

import {
  createUser,
  findUserByEmail,
  findUserById,
  getRefreshTokenRecord,
  revokeAllUserRefreshTokens,
  revokeRefreshToken,
  storeRefreshToken,
  verifyUserPassword,
} from "../authStore.js";
import { UserAuth } from "../middleware/userAuth.js";
import { createIpRateLimiter } from "../middleware/rateLimit.js";
import { issueTokens, verifyRefreshToken } from "../utils/tokens.js";
import { RATE_LIMITS, REFRESH_TOKEN_TTL } from "../config/env.js";

const router = express.Router();

const authRateLimiter = createIpRateLimiter({
  windowMs: RATE_LIMITS.authWindowMs,
  max: RATE_LIMITS.authMax,
});

const refreshRateLimiter = createIpRateLimiter({
  windowMs: RATE_LIMITS.authWindowMs,
  max: RATE_LIMITS.refreshMax,
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post("/register", authRateLimiter, async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body || {};

    if (!name || typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ message: "Geçerli bir ad soyad giriniz (en az 2 karakter).", error: "VALIDATION_ERROR" });
    }

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim()) || email.trim().length > 120) {
      return res.status(400).json({ message: "Geçerli bir e-posta adresi giriniz.", error: "VALIDATION_ERROR" });
    }

    if (!password || typeof password !== "string" || password.length < 6 || password.length > 100) {
      return res.status(400).json({ message: "Şifre en az 6 karakter olmalıdır.", error: "VALIDATION_ERROR" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
      return res.status(409).json({ message: "Bu e-posta adresi ile kayıtlı bir hesap zaten var.", error: "EMAIL_EXISTS" });
    }

    const user = await createUser({
      name: name.trim(),
      email: normalizedEmail,
      password,
      phone: typeof phone === "string" ? phone.trim() : "",
    });

    const tokens = issueTokens(user);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL * 1000);
    await storeRefreshToken(user.id || user._id, tokens.refreshToken, expiresAt);

    return res.status(201).json({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: String(user.id || user._id),
        name: user.name,
        email: user.email,
        role: user.role || "customer",
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/login", authRateLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || typeof email !== "string" || !password || typeof password !== "string") {
      return res.status(400).json({ message: "E-posta ve şifre zorunludur.", error: "VALIDATION_ERROR" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return res.status(401).json({ message: "E-posta veya şifre hatalı.", error: "INVALID_CREDENTIALS" });
    }

    const isValid = await verifyUserPassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ message: "E-posta veya şifre hatalı.", error: "INVALID_CREDENTIALS" });
    }

    const tokens = issueTokens(user);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL * 1000);
    await storeRefreshToken(user.id || user._id, tokens.refreshToken, expiresAt);

    return res.json({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: String(user.id || user._id),
        name: user.name,
        email: user.email,
        role: user.role || "customer",
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/refresh", refreshRateLimiter, async (req, res) => {
  const { refreshToken } = req.body || {};

  if (!refreshToken || typeof refreshToken !== "string") {
    return res.status(401).json({ message: "Yetkisiz erişim. Oturum anahtarı zorunludur.", error: "AUTH_REQUIRED" });
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    const userId = decoded.userId || decoded.sub;

    const tokenRecord = await getRefreshTokenRecord(refreshToken);
    if (!tokenRecord) {
      return res.status(401).json({ message: "Oturum anahtarı bulunamadı veya süresi doldu.", error: "TOKEN_INVALID" });
    }

    if (tokenRecord.revoked) {
      // Possible token reuse attack detected: invalidate all sessions for this user
      await revokeAllUserRefreshTokens(userId);
      return res.status(401).json({ message: "Geçersiz oturum anahtarı. Lütfen tekrar giriş yapın.", error: "TOKEN_REVOKED" });
    }

    const user = await findUserById(userId);
    if (!user) {
      return res.status(401).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    // Refresh token rotation: revoke used token, issue new pair
    await revokeRefreshToken(refreshToken);

    const tokens = issueTokens(user);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL * 1000);
    await storeRefreshToken(user.id || user._id, tokens.refreshToken, expiresAt);

    return res.json(tokens);
  } catch {
    return res.status(401).json({ message: "Oturum süreniz doldu. Lütfen tekrar giriş yapın.", error: "AUTH_REQUIRED" });
  }
});

router.post("/logout", async (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken && typeof refreshToken === "string") {
    await revokeRefreshToken(refreshToken).catch(() => {});
  }
  return res.json({ message: "Çıkış yapıldı.", success: true });
});

router.get("/me", UserAuth, async (req, res, next) => {
  try {
    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    return res.json({
      id: String(user.id || user._id),
      name: user.name || "Kullanıcı",
      email: user.email,
      phone: user.phone || "",
      role: user.role || "customer",
      addresses: user.addresses || [],
    });
  } catch (err) {
    return next(err);
  }
});

router.put("/me", UserAuth, async (req, res, next) => {
  try {
    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    const { name, phone } = req.body || {};
    if (name && typeof name === "string") {
      user.name = name.trim();
    }
    if (phone && typeof phone === "string") {
      user.phone = phone.trim();
    }

    if (user.save) {
      await user.save();
    }

    return res.json({
      id: String(user.id || user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      role: user.role || "customer",
      addresses: user.addresses || [],
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
