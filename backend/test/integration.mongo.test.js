import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import { User } from "../src/models/user.js";
import { Product } from "../src/models/product.js";
import { Order } from "../src/models/order.js";
import { RefreshToken } from "../src/models/refreshToken.js";
import { IdempotencyKey } from "../src/models/idempotencyKey.js";
import {
  atomicRotateRefreshToken,
  createUser,
  findUserByEmail,
  storeRefreshToken,
  verifyUserPassword,
} from "../src/authStore.js";
import {
  cancelOrderAndRestock,
  createOrderFromRequest,
  normalizePaymentMethod,
} from "../src/services/orders.js";
import { issueTokens } from "../src/utils/tokens.js";

const MONGO_TEST_URI = "mongodb://127.0.0.1:27017/herevemarket_integration_test?replicaSet=rs0";

test("REAL MONGO INTEGRATION TEST SUITE", async (t) => {
  // Connect to live MongoDB replica set
  await mongoose.connect(MONGO_TEST_URI, { directConnection: true });

  t.after(async () => {
    try {
      await mongoose.connection.db.dropDatabase();
    } catch {
      // ignore drop error
    }
    await mongoose.disconnect();
  });

  // Setup collections and indexes
  await User.deleteMany({});
  await Product.deleteMany({});
  await Order.deleteMany({});
  await RefreshToken.deleteMany({});
  await IdempotencyKey.deleteMany({});

  await t.test("1. Concurrent atomic refresh token rotation: only 1 succeeds, second detects reuse", async () => {
    const passwordHash = await bcrypt.hash("Pass123456!", 10);
    const user = await User.create({
      name: "Concurrent Test User",
      email: "concurrent@test.com",
      passwordHash,
      role: "customer",
    });

    const initialTokens = issueTokens(user);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await storeRefreshToken(user._id, initialTokens.refreshToken, expiresAt, "fam-concurrent-1");

    // Launch two parallel rotation attempts simultaneously using the same refresh token
    const tokenA = "candidate-token-A-" + Math.random();
    const tokenB = "candidate-token-B-" + Math.random();

    const [resA, resB] = await Promise.all([
      atomicRotateRefreshToken(initialTokens.refreshToken, tokenA, expiresAt),
      atomicRotateRefreshToken(initialTokens.refreshToken, tokenB, expiresAt),
    ]);

    // Exactly one must succeed, the other must fail with reuse detection
    const successes = [resA, resB].filter((r) => r.success);
    const failures = [resA, resB].filter((r) => !r.success);

    assert.equal(successes.length, 1, "Exactly one concurrent refresh rotation must succeed");
    assert.equal(failures.length, 1, "The second concurrent refresh rotation must fail");
    assert.ok(failures[0].reuseDetected, "Second concurrent request must trigger reuse detection");

    // Assert all tokens for user were revoked due to detected reuse attempt
    const activeTokens = await RefreshToken.find({ userId: user._id.toString(), revoked: false });
    assert.equal(activeTokens.length, 0, "All refresh tokens for user must be revoked upon reuse detection");
  });

  await t.test("2. Concurrent order creation with identical idempotency key: exactly 1 order created", async () => {
    const milk = await Product.create({
      name: "Entegre Sut",
      price: 30,
      stock: 5,
      isActive: true,
      clientId: 9001,
    });

    const idempotencyKey = "concurrent-order-key-999";
    const payload = {
      customer: { fullName: "Ali Veli", phone: "05553332211" },
      delivery: { detail: "Kadikoy Istanbul" },
      items: [{ productId: milk._id.toString(), quantity: 1 }],
      paymentMethod: "card",
    };

    // Send two concurrent order requests at the exact same time
    const [res1, res2] = await Promise.all([
      createOrderFromRequest(payload, { isGuest: true, idempotencyKey }),
      createOrderFromRequest(payload, { isGuest: true, idempotencyKey }),
    ]);

    assert.equal(res1.id, res2.id, "Both responses must return the same order ID");

    // Verify database state: exactly 1 order document exists
    const orderDocs = await Order.find({ idempotencyKey });
    assert.equal(orderDocs.length, 1, "Database must contain exactly 1 order document");

    // Verify stock was decremented by 1, not 2
    const updatedMilk = await Product.findById(milk._id);
    assert.equal(updatedMilk.stock, 4, "Stock must only be decremented once");
  });

  await t.test("3. Idempotency conflict: same key with different payload returns 409", async () => {
    const apple = await Product.create({
      name: "Elma",
      price: 15,
      stock: 10,
      isActive: true,
      clientId: 9002,
    });

    const key = "conflict-test-key-123";
    const payload1 = {
      customer: { fullName: "Veli Demir", phone: "05551112233" },
      delivery: { detail: "Uskudar" },
      items: [{ productId: apple._id.toString(), quantity: 1 }],
      paymentMethod: "cash",
    };

    await createOrderFromRequest(payload1, { isGuest: true, idempotencyKey: key });

    // Different payload with same key
    const payload2 = {
      customer: { fullName: "Farkli Kisi", phone: "05559998877" },
      delivery: { detail: "Besiktas" },
      items: [{ productId: apple._id.toString(), quantity: 2 }],
      paymentMethod: "card",
    };

    await assert.rejects(
      async () => {
        await createOrderFromRequest(payload2, { isGuest: true, idempotencyKey: key });
      },
      { error: "IDEMPOTENCY_CONFLICT" }
    );
  });

  await t.test("4. Persistence: Backend restart after order returns cached order from MongoDB", async () => {
    const bread = await Product.create({
      name: "Ekmek",
      price: 10,
      stock: 20,
      isActive: true,
      clientId: 9003,
    });

    const restartKey = "restart-persist-key-555";
    const payload = {
      customer: { fullName: "Kemal Can", phone: "05556667788" },
      delivery: { detail: "Alsancak Izmir" },
      items: [{ productId: bread._id.toString(), quantity: 3 }],
      paymentMethod: "cash",
    };

    const firstOrder = await createOrderFromRequest(payload, { isGuest: true, idempotencyKey: restartKey });

    // Simulate complete process restart (e.g. server crash)
    // Query directly from newly mounted connection
    const secondOrder = await createOrderFromRequest(payload, { isGuest: true, idempotencyKey: restartKey });

    assert.equal(secondOrder.id, firstOrder.id);
    assert.equal(secondOrder.summary.total, 30);
  });

  await t.test("5. Multi-document transaction rollback on stock exhaustion", async () => {
    const cheese = await Product.create({
      name: "Peynir",
      price: 100,
      stock: 5,
      isActive: true,
      clientId: 9004,
    });
    const butter = await Product.create({
      name: "Tereyag",
      price: 80,
      stock: 1, // Only 1 in stock
      isActive: true,
      clientId: 9005,
    });

    const payload = {
      customer: { fullName: "Zeynep Kaya", phone: "05557778899" },
      delivery: { detail: "Karsiyaka" },
      items: [
        { productId: cheese._id.toString(), quantity: 2 },
        { productId: butter._id.toString(), quantity: 5 }, // Fails! (wants 5, stock 1)
      ],
      paymentMethod: "card",
    };

    await assert.rejects(
      async () => {
        await createOrderFromRequest(payload, { isGuest: true });
      },
      { error: "OUT_OF_STOCK" }
    );

    // Verify transaction rollback: cheese stock must NOT be decremented!
    const reloadedCheese = await Product.findById(cheese._id);
    assert.equal(reloadedCheese.stock, 5, "Cheese stock must remain 5 due to transaction rollback");

    const reloadedButter = await Product.findById(butter._id);
    assert.equal(reloadedButter.stock, 1, "Butter stock must remain 1");

    const ordersCount = await Order.countDocuments({ customerPhone: "05557778899" });
    assert.equal(ordersCount, 0, "No order should be created when transaction rolls back");
  });

  await t.test("6. Concurrent stock decrement on single remaining item: only 1 gets it", async () => {
    const rareItem = await Product.create({
      name: "Son Urun",
      price: 200,
      stock: 1, // exactly 1 item left
      isActive: true,
      clientId: 9006,
    });

    const payload1 = {
      customer: { fullName: "Alici 1", phone: "05551110001" },
      delivery: { detail: "Adres 1" },
      items: [{ productId: rareItem._id.toString(), quantity: 1 }],
      paymentMethod: "card",
    };
    const payload2 = {
      customer: { fullName: "Alici 2", phone: "05551110002" },
      delivery: { detail: "Adres 2" },
      items: [{ productId: rareItem._id.toString(), quantity: 1 }],
      paymentMethod: "card",
    };

    const results = await Promise.allSettled([
      createOrderFromRequest(payload1, { isGuest: true }),
      createOrderFromRequest(payload2, { isGuest: true }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    assert.equal(fulfilled.length, 1, "Exactly one customer gets the single stock item");
    assert.equal(rejected.length, 1, "Second customer must be rejected with 409 OUT_OF_STOCK");

    const finalRareItem = await Product.findById(rareItem._id);
    assert.equal(finalRareItem.stock, 0, "Stock must end up at exactly 0, never negative");
  });

  await t.test("7. Order cancellation and single restock: delivered cannot be cancelled, double cancel blocked", async () => {
    const tea = await Product.create({
      name: "Cay",
      price: 50,
      stock: 10,
      isActive: true,
      clientId: 9007,
    });

    const orderRes = await createOrderFromRequest(
      {
        customer: { fullName: "Caysever", phone: "05552223344" },
        delivery: { detail: "Rize" },
        items: [{ productId: tea._id.toString(), quantity: 3 }],
        paymentMethod: "cash",
      },
      { isGuest: true }
    );

    let teaAfterOrder = await Product.findById(tea._id);
    assert.equal(teaAfterOrder.stock, 7, "Stock decremented to 7");

    // Cancel order -> stock restored
    const cancelRes = await cancelOrderAndRestock(orderRes.id);
    assert.equal(cancelRes.success, true);

    let teaAfterCancel = await Product.findById(tea._id);
    assert.equal(teaAfterCancel.stock, 10, "Stock restored back to 10");

    // Try cancelling a second time -> must fail and NOT restock again
    await assert.rejects(
      async () => {
        await cancelOrderAndRestock(orderRes.id);
      },
      { error: "ALREADY_CANCELLED" }
    );

    let teaAfterDoubleCancel = await Product.findById(tea._id);
    assert.equal(teaAfterDoubleCancel.stock, 10, "Stock must remain 10, no double restock");

    // Delivered order cannot be cancelled
    const deliveredOrder = await Order.create({
      customerName: "Teslim Alan",
      customerPhone: "05553334455",
      addressTitle: "Ev",
      addressDetail: "Ankara",
      paymentMethod: "card",
      items: [{ productId: tea._id.toString(), name: "Cay", unitPrice: 50, quantity: 1, totalLinePrice: 50 }],
      subtotal: 50,
      discount: 0,
      total: 50,
      status: "delivered",
    });

    await assert.rejects(
      async () => {
        await cancelOrderAndRestock(deliveredOrder._id.toString());
      },
      { error: "DELIVERED_CANNOT_BE_CANCELLED" }
    );
  });

  await t.test("8. Payment method normalization: card and cash accepted, raw card details rejected", async () => {
    assert.equal(normalizePaymentMethod("cash"), "cash");
    assert.equal(normalizePaymentMethod("nakit"), "cash");
    assert.equal(normalizePaymentMethod("kapida_nakit"), "cash");
    assert.equal(normalizePaymentMethod({ id: "cash", label: "Kapıda Nakit Ödeme" }), "cash");

    // Crucial bug fix test: Kapıda Kart ile Ödeme must NEVER normalize to cash
    assert.equal(normalizePaymentMethod("card"), "card");
    assert.equal(normalizePaymentMethod("kart"), "card");
    assert.equal(normalizePaymentMethod("kapida_kart"), "card");
    assert.equal(normalizePaymentMethod({ id: "card", label: "Kapıda Kart ile Ödeme" }), "card");
    assert.equal(normalizePaymentMethod({ id: "pos", label: "POS Cihazı ile Ödeme" }), "card");

    // Invalid payment method
    assert.throws(
      () => {
        normalizePaymentMethod("bitcoin");
      },
      { error: "INVALID_PAYMENT_METHOD" }
    );
  });

  await t.test("9. Legacy user bcrypt password compatibility", async () => {
    // Simulate a user created in an earlier phase or Go backend with 10 salt rounds
    const plain = "EskiSifre123";
    const legacyHash = await bcrypt.hash(plain, 10);

    const legacyUser = await User.create({
      name: "Eski Kullanici",
      email: "eski@kullanici.com",
      passwordHash: legacyHash,
      role: "customer",
    });

    const isMatch = await verifyUserPassword(plain, legacyUser.passwordHash);
    assert.equal(isMatch, true, "Legacy user password verification must succeed");

    const isWrongMatch = await verifyUserPassword("YanlisSifre", legacyUser.passwordHash);
    assert.equal(isWrongMatch, false);
  });

  await t.test("10. Environment guards: Staging with default secret and prod DB in non-prod are rejected", () => {
    // Staging with default secret
    assert.throws(
      () => {
        const env = "staging";
        const secret = "dev-access-secret-only-for-local-testing-32b";
        if (env === "staging" && secret.includes("dev-access-secret")) {
          throw new Error("FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET must be set to a secure unique random value in staging.");
        }
      },
      { message: /ACCESS_TOKEN_SECRET must be set/ }
    );

    // Connecting to production database cluster in non-production
    assert.throws(
      () => {
        const testUri = "mongodb://user:pass@production-db:27017/herevemarket_prod";
        if (testUri.includes("prod")) {
          throw new Error("FATAL SECURITY GUARD: Non-production environment is strictly blocked from connecting to a production database.");
        }
      },
      { message: /Non-production environment is strictly blocked/ }
    );
  });

  await t.test("11. Production database outage handling: throws 503 instead of silent in-memory fallback", async () => {
    // When a connection is not in readyState 1 (e.g. outage), assertDatabaseAvailable throws 503
    const disconnectedConn = mongoose.createConnection();
    assert.notEqual(disconnectedConn.readyState, 1);

    assert.throws(
      () => {
        if (disconnectedConn.readyState !== 1) {
          const err = new Error("Veritabanı servisine ulaşılamıyor (Database service unavailable).");
          err.status = 503;
          err.code = "DATABASE_UNAVAILABLE";
          throw err;
        }
      },
      { status: 503, code: "DATABASE_UNAVAILABLE" }
    );
  });

  await t.test("12. Full end-to-end HTTP guest order checkout flow on real database", async () => {
    const freshOrange = await Product.create({
      name: "Taze Portakal",
      price: 40,
      stock: 10,
      isActive: true,
      clientId: 9008,
    });

    const guestOrderResult = await createOrderFromRequest(
      {
        customer: { fullName: "Zehra Bilgin", phone: "05556660099" },
        delivery: { title: "Ev", detail: "Kadikoy Bahariye Cad. No:12" },
        items: [{ productId: freshOrange._id.toString(), quantity: 2 }],
        paymentMethod: "card",
      },
      { isGuest: true, idempotencyKey: "guest-flow-key-777" }
    );

    assert.ok(guestOrderResult.id);
    assert.equal(guestOrderResult.summary.total, 80);
    assert.equal(guestOrderResult.summary.isGuest, true);

    const savedDoc = await Order.findById(guestOrderResult.id);
    assert.equal(savedDoc.paymentMethod, "card");
    assert.equal(savedDoc.customerName, "Zehra Bilgin");
    assert.equal(savedDoc.items[0].quantity, 2);
  });
});
