import test from "node:test";
import assert from "node:assert/strict";

import { createOrderFromRequest, __resetIdempotencyStoreForTests } from "../src/services/orders.js";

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

test("ORDER SECURITY: Empty cart rejection", async () => {
  await assert.rejects(
    () =>
      createOrderFromRequest(
        {
          customer: { fullName: "Ali Veli", phone: "05551112233" },
          delivery: { detail: "Kadıköy" },
          items: [],
          paymentMethod: "cash",
        },
        { isGuest: true }
      ),
    { message: /Sepet boş olamaz/ }
  );
});

test("ORDER SECURITY: Negative or invalid quantity rejection", async () => {
  await assert.rejects(
    () =>
      createOrderFromRequest(
        {
          customer: { fullName: "Ali Veli", phone: "05551112233" },
          delivery: { detail: "Kadıköy" },
          items: [{ productId: "1001", quantity: -2 }],
          paymentMethod: "cash",
        },
        { isGuest: true }
      ),
    { message: /quantity 1-50 aralığında/ }
  );
});

test("ORDER SECURITY: Inactive or deleted product rejection", async () => {
  const inactiveProduct = {
    _id: "507f1f77bcf86cd799439014",
    clientId: 400,
    name: "Inactive Item",
    price: 30,
    stock: 10,
    isActive: false,
    async save() {},
  };

  const ProductModel = {
    findOne: () => fakeQuery(null), // loadProduct filters out isActive: false
  };
  const OrderModel = { create: async () => [] };

  await assert.rejects(
    () =>
      createOrderFromRequest(
        {
          customer: { fullName: "Ali Veli", phone: "05551112233" },
          delivery: { detail: "Kadıköy" },
          items: [{ productId: "400", quantity: 1 }],
          paymentMethod: "cash",
        },
        { isGuest: true },
        { ProductModel, OrderModel, startSession: async () => createSession() }
      ),
    { message: /Ürün bulunamadı veya satışta değil/ }
  );
});

test("ORDER SECURITY: Sale pricing takes precedence over regular price", async () => {
  const saleProduct = {
    _id: "507f1f77bcf86cd799439015",
    clientId: 500,
    name: "Promo Milk",
    price: 40,
    saleEnabled: true,
    salePrice: 28.5,
    stock: 10,
    isActive: true,
    isDeleted: false,
    async save() {},
  };

  let savedDoc;
  const ProductModel = { findOne: () => fakeQuery(saleProduct) };
  const OrderModel = {
    async create([doc]) {
      savedDoc = { ...doc, id: "order-promo-1" };
      return [savedDoc];
    },
  };

  const result = await createOrderFromRequest(
    {
      customer: { fullName: "Fatma Yılmaz", phone: "05552223344" },
      delivery: { detail: "Beşiktaş, Istanbul" },
      items: [{ productId: "500", quantity: 2, price: 999 }], // tampered price
      paymentMethod: "card",
    },
    { isGuest: true },
    { ProductModel, OrderModel, startSession: async () => createSession() }
  );

  assert.equal(savedDoc.items[0].unitPrice, 28.5, "Server must use salePrice");
  assert.equal(savedDoc.items[0].totalLinePrice, 57.0);
  assert.equal(result.summary.total, 57.0);
  assert.equal(saleProduct.stock, 8, "Stock must be decremented by 2");
});

test("ORDER SECURITY: Duplicate product items in same payload are aggregated", async () => {
  const tea = {
    _id: "507f1f77bcf86cd799439016",
    clientId: 600,
    name: "Black Tea",
    price: 50,
    stock: 5,
    isActive: true,
    isDeleted: false,
    async save() {},
  };

  let savedDoc;
  const ProductModel = { findOne: () => fakeQuery(tea) };
  const OrderModel = {
    async create([doc]) {
      savedDoc = { ...doc, id: "order-tea-1" };
      return [savedDoc];
    },
  };

  // Same product sent twice (quantity 2 + quantity 2 = 4 total)
  const result = await createOrderFromRequest(
    {
      customer: { fullName: "Caner Erkin", phone: "05553334455" },
      delivery: { detail: "Üsküdar, Istanbul" },
      items: [
        { productId: "600", quantity: 2 },
        { productId: "600", quantity: 2 },
      ],
      paymentMethod: "cash",
    },
    { isGuest: true },
    { ProductModel, OrderModel, startSession: async () => createSession() }
  );

  assert.equal(tea.stock, 1, "Stock was 5, decremented by 4 total");
  assert.equal(result.summary.total, 200);
});

test("ORDER SECURITY: Idempotency prevents double order creation and stock loss", async () => {
  __resetIdempotencyStoreForTests();

  const oil = {
    _id: "507f1f77bcf86cd799439017",
    clientId: 700,
    name: "Olive Oil",
    price: 150,
    stock: 10,
    isActive: true,
    isDeleted: false,
    async save() {},
  };

  let createdCount = 0;
  const ProductModel = { findOne: () => fakeQuery(oil) };
  const OrderModel = {
    findOne: async () => null,
    async create([doc]) {
      createdCount += 1;
      return [{ ...doc, id: "order-idempotent-1" }];
    },
  };

  const idempotencyKey = "req-uuid-12345-abcde";

  // First Request
  const order1 = await createOrderFromRequest(
    {
      customer: { fullName: "Ahmet Kurt", phone: "05554445566" },
      delivery: { detail: "Bornova, Izmir" },
      items: [{ productId: "700", quantity: 2 }],
      paymentMethod: "card",
    },
    { isGuest: true, idempotencyKey },
    { ProductModel, OrderModel, startSession: async () => createSession() }
  );

  assert.equal(createdCount, 1);
  assert.equal(oil.stock, 8); // 10 - 2 = 8

  // Second duplicate request with the exact same idempotency key (e.g. user pressed button twice or network retried)
  const order2 = await createOrderFromRequest(
    {
      customer: { fullName: "Ahmet Kurt", phone: "05554445566" },
      delivery: { detail: "Bornova, Izmir" },
      items: [{ productId: "700", quantity: 2 }],
      paymentMethod: "card",
    },
    { isGuest: true, idempotencyKey },
    { ProductModel, OrderModel, startSession: async () => createSession() }
  );

  assert.equal(createdCount, 1, "Order create must NOT be called second time");
  assert.equal(oil.stock, 8, "Stock must NOT be decremented again");
  assert.equal(order2.id, order1.id, "Second response must match existing order ID");
});
