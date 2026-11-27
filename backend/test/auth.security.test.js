import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../src/app.js";
import { __seedTestUser, __resetTestAuthStore } from "../src/authStore.js";
import { issueTokens } from "../src/utils/tokens.js";

test("AUTH SECURITY: Registration, duplicate email rejection, login, and token lifecycle", async (t) => {
  __resetTestAuthStore();
  const app = createApp();
  const server = app.listen(0);

  t.after(() => {
    server.close();
  });

  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // 1. Successful Registration
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Mehmet Demir",
      email: "Mehmet.Demir@Example.Com ", // test normalization
      password: "StrongPassword123!",
    }),
  });
  assert.equal(regRes.status, 201, "Expected 201 for valid registration");
  const regData = await regRes.json();
  assert.ok(regData.accessToken);
  assert.ok(regData.refreshToken);
  assert.equal(regData.user.email, "mehmet.demir@example.com", "Email must be normalized to lowercase and trimmed");
  assert.equal(regData.user.role, "customer", "Role must default to customer");

  // 2. Duplicate registration attempt with same email (different casing)
  const dupRes = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Mehmet Clone",
      email: "mehmet.demir@example.com",
      password: "StrongPassword123!",
    }),
  });
  assert.equal(dupRes.status, 409, "Expected 409 Conflict for duplicate email");
  const dupData = await dupRes.json();
  assert.match(dupData.message, /zaten var/i);

  // 3. Weak password rejection
  const weakPassRes = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "User",
      email: "new@example.com",
      password: "123", // under 6 chars
    }),
  });
  assert.equal(weakPassRes.status, 400, "Expected 400 for password < 6 chars");

  // 4. Successful Login with normalized email
  const loginRes = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "MEHMET.DEMIR@EXAMPLE.COM",
      password: "StrongPassword123!",
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.ok(loginData.accessToken);
  assert.ok(loginData.refreshToken);

  // 5. Failed Login with wrong password (no info leak)
  const wrongPassRes = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "mehmet.demir@example.com",
      password: "WrongPassword!",
    }),
  });
  assert.equal(wrongPassRes.status, 401);
  const wrongPassData = await wrongPassRes.json();
  assert.match(wrongPassData.message, /E-posta veya şifre hatalı/i);

  // 6. Failed Login with non-existent email (same generic message)
  const noUserRes = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "nobody@example.com",
      password: "SomePassword!",
    }),
  });
  assert.equal(noUserRes.status, 401);
  const noUserData = await noUserRes.json();
  assert.equal(noUserData.message, wrongPassData.message, "Error message must not leak whether email exists");

  // 7. Successful Token Refresh (Rotation)
  const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: loginData.refreshToken }),
  });
  assert.equal(refreshRes.status, 200);
  const refreshData = await refreshRes.json();
  assert.ok(refreshData.accessToken);
  assert.ok(refreshData.refreshToken);
  assert.notEqual(refreshData.refreshToken, loginData.refreshToken, "Rotated refresh token must be a new token");

  // 8. Refresh Token Reuse Attack Detection (old token used again)
  const reuseRes = await fetch(`${baseUrl}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: loginData.refreshToken }),
  });
  assert.equal(reuseRes.status, 401, "Expected 401 for reused refresh token");

  // 9. Logout Invalidation
  const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: refreshData.refreshToken }),
  });
  assert.equal(logoutRes.status, 200);

  // After logout, the revoked refresh token must be rejected
  const revokedRefreshRes = await fetch(`${baseUrl}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: refreshData.refreshToken }),
  });
  assert.equal(revokedRefreshRes.status, 401, "Expected 401 for logged out/revoked token");

  // 10. Expired Access Token
  const expiredToken = issueTokens(
    { id: "test-user-id", email: "mehmet.demir@example.com", role: "customer" },
    { accessTtl: -10 } // already expired
  ).accessToken;

  const expiredRes = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);
  const expiredData = await expiredRes.json();
  assert.equal(expiredData.error, "TOKEN_EXPIRED");
});
