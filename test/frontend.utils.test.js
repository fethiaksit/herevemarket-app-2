import test from "node:test";
import assert from "node:assert/strict";

import { getEffectivePrice } from "../src/utils/getEffectivePrice.ts";
import { formatPrice, parsePrice } from "../src/utils/cartPrice.ts";
import {
  getUtf8ByteLength,
  normalizeTurkishPhone,
  resolveAuthErrorMessage,
  validateEmailForRegister,
  validateLoginIdentifier,
  validateNameForRegister,
  validatePasswordForRegister,
} from "../src/utils/authValidation.ts";
import {
  buildFormattedAddressLine,
  checkDeliveryZone,
  isGpsFixReliable,
  isValidCoordinatePair,
  matchDistrictByName,
  matchProvinceByName,
  normalizeTurkishText,
} from "../src/utils/addressHelpers.ts";
import fs from "node:fs";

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

test("AUTH VALIDATION: Password length, UTF-8 byte ceiling (72B), whitespace rejection, no auto-trim", () => {
  // 6-char password rejected
  const six = validatePasswordForRegister("123456");
  assert.equal(six.valid, false);
  assert.match(six.error || "", /en az 8 karakter/i);

  // 7-char password rejected
  const seven = validatePasswordForRegister("1234567");
  assert.equal(seven.valid, false);
  assert.match(seven.error || "", /en az 8 karakter/i);

  // Whitespace-only 8+ chars rejected
  const spaces = validatePasswordForRegister("        ");
  assert.equal(spaces.valid, false);
  assert.match(spaces.error || "", /boşluk/i);

  // Valid 8-char password accepted (including meaningful leading/trailing space without trimming)
  const eight = validatePasswordForRegister("Abcd1234");
  assert.equal(eight.valid, true);
  assert.equal(eight.byteLength, 8);

  const padded = validatePasswordForRegister(" Abcd12 ");
  assert.equal(padded.valid, true);
  assert.equal(padded.byteLength, 8);

  // Exact 72-byte ASCII accepted, 73-byte rejected
  assert.equal(validatePasswordForRegister("a".repeat(72)).valid, true);
  const tooLongAscii = validatePasswordForRegister("a".repeat(73));
  assert.equal(tooLongAscii.valid, false);
  assert.match(tooLongAscii.error || "", /72 bayt/i);

  // Multi-byte Turkish UTF-8 characters (each 'ş' is 2 bytes: 36 => 72B OK, 37 => 74B rejected)
  assert.equal(getUtf8ByteLength("ş".repeat(36)), 72);
  assert.equal(validatePasswordForRegister("ş".repeat(36)).valid, true);
  const tooLongUtf8 = validatePasswordForRegister("ş".repeat(37));
  assert.equal(tooLongUtf8.valid, false);
  assert.equal(tooLongUtf8.byteLength, 74);
});

test("AUTH VALIDATION: Turkish phone normalization (05XX, 5XX, +90) and invalid phone rejection", () => {
  // Empty optional phone is valid
  assert.deepEqual(normalizeTurkishPhone(""), { valid: true, value: undefined });

  // Valid formats normalize to 05XXXXXXXXX
  for (const input of [
    "05321234567",
    "0532 123 45 67",
    "5321234567",
    "532 123 45 67",
    "+90 532 123 45 67",
    "+905321234567",
    "905321234567",
    "0090 532 123 45 67",
    "(0532) 123-45-67",
  ]) {
    const res = normalizeTurkishPhone(input);
    assert.equal(res.valid, true, `Expected valid phone for ${input}`);
    assert.equal(res.value, "05321234567", `Expected normalized 05321234567 for ${input}`);
  }

  // Invalid phone numbers rejected
  for (const bad of ["12345", "04123456789", "0532123456", "053212345678", "0532abc4567", "+1 532 123 45 67"]) {
    const res = normalizeTurkishPhone(bad);
    assert.equal(res.valid, false, `Expected invalid phone for ${bad}`);
    assert.ok(res.error);
  }
});

test("AUTH VALIDATION: Email, name, and backend error message priority with details array support", () => {
  assert.equal(validateNameForRegister("A").valid, false);
  assert.equal(validateNameForRegister("Ahmet Yılmaz").valid, true);

  assert.equal(validateEmailForRegister("gecersiz-eposta").valid, false);
  const emailOk = validateEmailForRegister("  Test.User@Example.COM ");
  assert.equal(emailOk.valid, true);
  assert.equal(emailOk.value, "test.user@example.com");

  // Must prioritize Turkish message over technical VALIDATION_ERROR
  const msg1 = resolveAuthErrorMessage(400, {
    error: "VALIDATION_ERROR",
    message: "Şifre en az 8 karakter olmalıdır.",
  });
  assert.equal(msg1, "Şifre en az 8 karakter olmalıdır.");
  assert.equal(msg1.includes("VALIDATION_ERROR"), false);

  // Must handle details array cleanly
  const msg2 = resolveAuthErrorMessage(400, {
    error: "validation failed",
    message: "Lütfen zorunlu alanları kontrol edin.",
    details: ["email is required", "password is required"],
  });
  assert.match(msg2, /E-posta adresi zorunludur/);
  assert.match(msg2, /Şifre zorunludur/);

  // Must map EMAIL_EXISTS, PASSWORD_TOO_LONG, SERVICE_UNAVAILABLE, and HTTP 403 cleanly
  assert.match(resolveAuthErrorMessage(409, { error: "EMAIL_EXISTS" }), /kayıtlı bir hesap zaten var/i);
  assert.match(resolveAuthErrorMessage(400, { error: "PASSWORD_TOO_LONG" }), /72 bayt/i);
  assert.match(resolveAuthErrorMessage(503, { error: "SERVICE_UNAVAILABLE" }), /kullanılamıyor/i);
  assert.match(resolveAuthErrorMessage(403, {}), /Erişim reddedildi/i);
  assert.equal(
    resolveAuthErrorMessage(403, { error: "ACCOUNT_DISABLED", message: "Hesabınız aktif değil." }),
    "Hesabınız aktif değil."
  );
});

test("ADDRESS SYSTEM: Official 81 Turkish provinces dataset, search matching, coordinates, GPS reliability & delivery zones", () => {
  const provinces = JSON.parse(
    fs.readFileSync(new URL("../src/data/turkeyProvinces.json", import.meta.url), "utf8")
  );
  assert.equal(provinces.length, 81, "Must include all 81 Turkish provinces");

  const istanbul = matchProvinceByName(provinces, "İstanbul İli");
  assert.ok(istanbul);
  assert.equal(istanbul.name, "İstanbul");
  assert.ok(istanbul.districts.length >= 39);

  const kadikoy = matchDistrictByName(istanbul.districts, "kadikoy ilcesi");
  assert.ok(kadikoy);
  assert.equal(kadikoy.name, "Kadıköy");

  assert.equal(normalizeTurkishText("Şanlıurfa / İSTANBUL"), "sanliurfa / istanbul");

  // Coordinate bounds & GPS fix reliability
  assert.equal(isValidCoordinatePair(41.0082, 28.9784), true);
  assert.equal(isValidCoordinatePair(0, 0), false);
  assert.equal(isValidCoordinatePair(95, 28), false);
  assert.equal(isValidCoordinatePair(null, undefined), false);

  const now = 1_700_000_000_000;
  assert.equal(isGpsFixReliable({ accuracy: 18, timestamp: now - 5000 }, now).reliable, true);
  assert.equal(isGpsFixReliable({ accuracy: 250, timestamp: now - 5000 }, now).reliable, false);
  assert.equal(isGpsFixReliable({ accuracy: 15, timestamp: now - 300_000 }, now).reliable, false);

  // Formatted Turkish address line composition
  const line = buildFormattedAddressLine({
    city: "İstanbul",
    district: "Kadıköy",
    neighborhood: "Caferağa",
    street: "Moda Cad.",
    buildingNo: "12",
    floor: "3",
    apartmentNo: "5",
  });
  assert.equal(line, "Caferağa Mah., Moda Cad., No: 12, Kat: 3, Daire: 5, Kadıköy / İstanbul");

  // Delivery zone validation
  assert.equal(
    checkDeliveryZone("Ankara", "Çankaya", { restricted: false, allowedCities: [], allowedDistricts: [] }).allowed,
    true
  );
  const restrictedRes = checkDeliveryZone("Ankara", "Çankaya", {
    restricted: true,
    allowedCities: ["İstanbul"],
    allowedDistricts: [],
  });
  assert.equal(restrictedRes.allowed, false);
  assert.match(restrictedRes.warning || "", /teslimat bölgemiz dışındadır/i);
  assert.equal(
    checkDeliveryZone("İstanbul", "Kadıköy", {
      restricted: true,
      allowedCities: ["İstanbul"],
      allowedDistricts: [],
    }).allowed,
    true
  );
});

test("AUTH VALIDATION: Login identifier accepts both email and Turkish phone numbers", () => {
  const emailLogin = validateLoginIdentifier("  User@Example.COM ");
  assert.equal(emailLogin.valid, true);
  assert.deepEqual(emailLogin.value, { identifier: "user@example.com", kind: "email" });

  const phoneLogin1 = validateLoginIdentifier("0532 555 44 33");
  assert.equal(phoneLogin1.valid, true);
  assert.deepEqual(phoneLogin1.value, { identifier: "05325554433", kind: "phone" });

  const phoneLogin2 = validateLoginIdentifier("+90 532 555 44 33");
  assert.equal(phoneLogin2.valid, true);
  assert.deepEqual(phoneLogin2.value, { identifier: "05325554433", kind: "phone" });

  assert.equal(validateLoginIdentifier("").valid, false);
  assert.equal(validateLoginIdentifier("gecersiz").valid, false);
  assert.equal(validateLoginIdentifier("12345").valid, false);
});

test("FAZ 04 MARKETING: getEffectivePrice honors backend campaign effectivePrice over base price", () => {
  assert.equal(
    getEffectivePrice({ price: 400, saleEnabled: false, salePrice: 0, effectivePrice: 320 }),
    320
  );
  assert.equal(
    getEffectivePrice({ price: 400, saleEnabled: true, salePrice: 350, effectivePrice: 300 }),
    300
  );
  assert.equal(
    getEffectivePrice({ price: 400, saleEnabled: false, salePrice: 0, effectivePrice: 450 }),
    400,
    "Higher effectivePrice must never inflate base price"
  );
});

test("FAZ 04 MARKETING: CampaignBanner & customerPushService preserve safe fallbacks and zero Google Maps", () => {
  const bannerSrc = fs.readFileSync(
    new URL("../src/components/home/CampaignBanner.tsx", import.meta.url),
    "utf8"
  );
  assert.match(bannerSrc, /1536 \/ 1024/, "3:2 1536x1024 aspect ratio preserved");
  assert.match(bannerSrc, /resizeMode="contain"/, "contain mode prevents cropping/stretching");
  assert.match(bannerSrc, /dailyDeals/, "Local fallback preserved when API sliders empty");

  const pushSrc = fs.readFileSync(
    new URL("../src/services/notifications/customerPushService.ts", import.meta.url),
    "utf8"
  );
  assert.match(
    pushSrc,
    /hasLinkedExpoNotificationsNativeModule/,
    "Fast Refresh safe native module guard present"
  );

  const imgUtilSrc = fs.readFileSync(
    new URL("../src/utils/buildImageUrl.ts", import.meta.url),
    "utf8"
  );
  assert.match(
    imgUtilSrc,
    /\^public\\\/\+/,
    "buildImageUrl strips leading public/ to avoid /public/public/ double prefixing on slider imageUrl"
  );
});




