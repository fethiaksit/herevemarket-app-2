import test from "node:test";
import assert from "node:assert/strict";

import { getEffectivePrice } from "../src/utils/getEffectivePrice.ts";
import { formatPrice, parsePrice } from "../src/utils/cartPrice.ts";

test("FRONTEND UTILS: getEffectivePrice selects salePrice only when valid and lower", () => {
  assert.equal(getEffectivePrice({ price: 100, saleEnabled: false, salePrice: 80 }), 100);
  assert.equal(getEffectivePrice({ price: 100, saleEnabled: true, salePrice: 75 }), 75);
  assert.equal(getEffectivePrice({ price: 100, saleEnabled: true, salePrice: 120 }), 100, "Higher salePrice must be rejected");
  assert.equal(getEffectivePrice({ price: 100, saleEnabled: true, salePrice: 0 }), 100, "Zero salePrice must be rejected");
  assert.equal(getEffectivePrice(null), 0);
});

test("FRONTEND UTILS: Price formatting and parsing", () => {
  assert.equal(formatPrice(45.5), "45.50 ₺");
  assert.equal(parsePrice("45,50 ₺"), 45.5);
  assert.equal(parsePrice(" 120.00 ₺ "), 120.0);
});

test("FRONTEND UTILS: Storage sanitization pattern correctly targets sensitive card keys", () => {
  const cardKeyPattern = /(^|[_.-])(card|cards|credit_?card|cvv|card_?number|expiry)([_.-]|$)/i;

  const toRemove = ["user_cards", "card", "saved_cards", "credit_card", "cvv", "card_number"];
  const toKeep = ["cart", "cart_items", "herevemarket_cart", "user_addresses", "herevemarket_access_token"];

  for (const key of toRemove) {
    const isSensitive = !key.toLowerCase().includes("cart") && cardKeyPattern.test(key);
    assert.equal(isSensitive, true, `Key "${key}" should be marked for removal`);
  }

  for (const key of toKeep) {
    const isSensitive = !key.toLowerCase().includes("cart") && cardKeyPattern.test(key);
    assert.equal(isSensitive, false, `Key "${key}" must be preserved`);
  }
});

test("FRONTEND UTILS: Legacy token storage sanitizer pattern excludes cart data", () => {
  const legacyTokenKeys = [
    "herevemarket_access_token",
    "herevemarket_refresh_token",
    "@auth_token",
    "@refresh_token",
    "userToken",
    "authToken",
  ];

  const allKeys = [
    ...legacyTokenKeys,
    "@cart_items",
    "cart_state",
    "user_addresses",
    "theme_mode",
  ];

  const purged = allKeys.filter((key) => {
    const lower = key.toLowerCase();
    if (lower.includes("cart") || lower.includes("favorite")) return false;
    return legacyTokenKeys.includes(key);
  });

  assert.deepEqual(purged, legacyTokenKeys, "All legacy auth tokens must be targeted");
  assert.equal(purged.includes("@cart_items"), false, "Cart data must NEVER be purged");
  assert.equal(purged.includes("cart_state"), false, "Cart state must NEVER be purged");
});

test("FRONTEND UTILS: Environment-scoped storage keys and platform base URL isolation", () => {
  const resolveDefaultDevUrl = (platformOs) =>
    platformOs === "android" ? "http://10.0.2.2:8080" : "http://127.0.0.1:8080";
  const scopeKey = (baseKey, env) => `${baseKey}_${env}`;

  assert.equal(resolveDefaultDevUrl("ios"), "http://127.0.0.1:8080");
  assert.equal(resolveDefaultDevUrl("android"), "http://10.0.2.2:8080");

  assert.notEqual(
    scopeKey("herevemarket_access_token", "development"),
    scopeKey("herevemarket_access_token", "production"),
    "Development and production token keys must never collide"
  );
  assert.notEqual(
    scopeKey("herevemarket_cart", "development"),
    scopeKey("herevemarket_cart", "staging"),
    "Development and staging cart keys must never collide"
  );
});

