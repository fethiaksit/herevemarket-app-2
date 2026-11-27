import test from "node:test";
import assert from "node:assert/strict";

import { createOrderFromRequest } from "../src/services/orders.js";

function createSession() {
  return {
    async withTransaction(fn) {
      await fn();
    },
    async endSession() {},
  };
}

function fakeQuery(value) {
  return {
    session() {
      return Promise.resolve(value);
    },
  };
}

test("CARD SECURITY: Payment method accepts cash/card, never stores raw card details", async () => {
  const soap = {
    _id: "507f1f77bcf86cd799439018",
    clientId: 800,
    name: "Soap",
    price: 25,
    stock: 10,
    isActive: true,
    isDeleted: false,
    async save() {},
  };

  let savedOrder;
  const ProductModel = { findOne: () => fakeQuery(soap) };
  const OrderModel = {
    async create([doc]) {
      savedOrder = doc;
      return [{ ...doc, id: "order-soap-1" }];
    },
  };

  // 1. Attempt to pass raw credit card details in payload must be strictly rejected
  await assert.rejects(
    async () => {
      await createOrderFromRequest(
        {
          customer: { fullName: "Test Müşteri", phone: "05559990011" },
          delivery: { detail: "Kadıköy" },
          items: [{ productId: "800", quantity: 1 }],
          paymentMethod: "card",
          cardNumber: "4543123456789012",
          cvv: "123",
          expiry: "12/28",
          cardHolder: "Test Müşteri",
        },
        { isGuest: true },
        { ProductModel, OrderModel, startSession: async () => createSession() }
      );
    },
    { message: /Doğrudan kredi kartı bilgisi kabul edilmemektedir/ }
  );

  // 2. Valid door payment method 'card' succeeds without raw card data
  await createOrderFromRequest(
    {
      customer: { fullName: "Test Müşteri", phone: "05559990011" },
      delivery: { detail: "Kadıköy" },
      items: [{ productId: "800", quantity: 1 }],
      paymentMethod: "card",
    },
    { isGuest: true },
    { ProductModel, OrderModel, startSession: async () => createSession() }
  );

  assert.equal(savedOrder.cardNumber, undefined, "Card number must not exist");
  assert.equal(savedOrder.cvv, undefined, "CVV must not exist");
  assert.equal(savedOrder.paymentMethod, "card");
});

test("CARD SECURITY: Storage sanitization pattern matches card keys but preserves cart and user tokens", () => {
  const cardKeyPattern = /(^|[_.-])(card|cards|credit_?card|cvv|card_?number|expiry)([_.-]|$)/i;

  // Keys that MUST be purged
  const sensitiveKeys = [
    "card",
    "cards",
    "user_cards",
    "saved_cards",
    "payment_card",
    "credit_card",
    "cvv",
    "card_number",
    "card_expiry",
  ];

  for (const key of sensitiveKeys) {
    const isSensitive = !key.toLowerCase().includes("cart") && cardKeyPattern.test(key);
    assert.equal(isSensitive, true, `Key "${key}" should be flagged for sanitization`);
  }

  // Keys that MUST NOT be touched
  const safeKeys = [
    "cart",
    "herevemarket_cart",
    "cart_items",
    "cartDetails",
    "herevemarket_access_token",
    "herevemarket_refresh_token",
    "user_addresses",
    "theme_mode",
  ];

  for (const key of safeKeys) {
    const shouldRemove = !key.toLowerCase().includes("cart") && cardKeyPattern.test(key);
    assert.equal(shouldRemove, false, `Safe key "${key}" must NOT be purged`);
  }
});
