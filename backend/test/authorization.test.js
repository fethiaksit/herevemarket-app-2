import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../src/app.js";
import { __seedTestUser, __resetTestAuthStore } from "../src/authStore.js";
import { issueTokens } from "../src/utils/tokens.js";

test("AUTHORIZATION: Role isolation, public endpoint access, admin restrictions, and legacy order protection", async (t) => {
  __resetTestAuthStore();

  const customerUser = __seedTestUser({
    id: "user-cust-123",
    email: "customer@domain.com",
    role: "customer",
    password: "password123",
  });

  const adminUser = __seedTestUser({
    id: "user-admin-999",
    email: "admin@domain.com",
    role: "admin",
    password: "password123",
  });

  const customerToken = issueTokens(customerUser).accessToken;
  const adminToken = issueTokens(adminUser).accessToken;

  const app = createApp();
  const server = app.listen(0);

  t.after(() => {
    server.close();
  });

  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // 1. Public catalog access for guest
  const productsRes = await fetch(`${baseUrl}/products`);
  assert.equal(productsRes.status, 200, "Guest must be able to view products");

  const categoriesRes = await fetch(`${baseUrl}/categories`);
  assert.equal(categoriesRes.status, 200, "Guest must be able to view categories");

  // 2. Guest blocked from admin endpoints
  const guestAdminRes = await fetch(`${baseUrl}/admin/api/orders`);
  assert.equal(guestAdminRes.status, 401, "Guest must receive 401 for admin endpoint");

  // 3. Normal customer blocked from admin endpoints (403 Forbidden)
  const customerAdminRes = await fetch(`${baseUrl}/admin/api/orders`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(customerAdminRes.status, 403, "Customer must receive 403 Forbidden for admin endpoint");
  const customerAdminData = await customerAdminRes.json();
  assert.equal(customerAdminData.error, "FORBIDDEN");

  // 4. Admin successfully accesses admin endpoints
  const adminRes = await fetch(`${baseUrl}/admin/api/me`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminRes.status, 200, "Admin must be authorized for admin endpoint");

  // 5. Legacy unprotected GET /orders must NOT be public!
  // In the legacy Go backend, GET /orders was completely open without authentication.
  const unauthedOrdersRes = await fetch(`${baseUrl}/orders`);
  assert.equal(unauthedOrdersRes.status, 401, "Legacy open GET /orders must require authentication");

  // 6. User profile scoping: GET /auth/me returns only authenticated user's own profile
  const meRes = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.id, "user-cust-123");
  assert.equal(meData.email, "customer@domain.com");
  assert.equal(meData.role, "customer");
});
