import crypto from "crypto";
import mongoose from "mongoose";

import { Order } from "../models/order.js";
import { Product } from "../models/product.js";
import { IdempotencyKey } from "../models/idempotencyKey.js";
import { APP_ENV } from "../config/env.js";

const PHONE_REGEX = /^(?:\+?90|0)?5\d{9}$/;

export class OrderError extends Error {
  constructor(status, message, error) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

export function toCents(amount) {
  return Math.round(Number(amount || 0) * 100);
}

export function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

function normalizeString(value, maxLen, { required = false, field = "field" } = {}) {
  const normalized = String(value ?? "").trim();
  if (required && !normalized) throw new OrderError(400, `${field} zorunludur.`, "VALIDATION_ERROR");
  if (normalized.length > maxLen) throw new OrderError(400, `${field} çok uzun.`, "VALIDATION_ERROR");
  return normalized;
}

export function normalizePhone(phone) {
  const raw = normalizeString(phone, 20, { required: true, field: "phone" }).replace(/\s+/g, "");
  if (!PHONE_REGEX.test(raw)) {
    throw new OrderError(400, "Geçersiz telefon numarası. Örnek: 05551234567", "VALIDATION_ERROR");
  }
  return raw;
}

/**
 * Görev 7 - Ödeme Yöntemi Normalizasyonu
 * Substring 'kapı' kontrolü kaldırıldı; Kapıda Kart ile Ödeme'nin yanlışlıkla cash olmasını engeller.
 * Yalnızca doğrulanmış enum değerleri kabul edilir: 'cash' ve 'card'.
 */
export function normalizePaymentMethod(value) {
  let methodId = value;
  if (value && typeof value === "object") {
    // Nesne gelirse strictly id veya paymentMethod alanını esas al
    methodId = value.id ?? value.paymentMethod ?? value.method;
  }

  const normalized = String(methodId ?? "").trim().toLowerCase();

  // Açık eşleşmeler
  if (normalized === "cash" || normalized === "nakit" || normalized === "kapida_nakit") {
    return "cash";
  }
  if (
    normalized === "card" ||
    normalized === "kart" ||
    normalized === "kapida_kart" ||
    normalized === "pos" ||
    normalized === "credit_card"
  ) {
    return "card";
  }

  throw new OrderError(
    400,
    "Geçersiz ödeme yöntemi. Yalnızca 'cash' (Kapıda Nakit) veya 'card' (Kapıda Kart) kabul edilir.",
    "INVALID_PAYMENT_METHOD"
  );
}

function parseProductId(productId) {
  const raw = String(productId ?? "").trim();
  if (!raw) throw new OrderError(400, "productId zorunludur.", "VALIDATION_ERROR");
  if (mongoose.Types.ObjectId.isValid(raw)) return { raw, objectId: new mongoose.Types.ObjectId(raw) };
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return { raw, numeric };
  return { raw };
}

async function loadProduct(ProductModel, parsedId, session) {
  if (parsedId.objectId) {
    const byObjectId = await ProductModel.findOne({
      _id: parsedId.objectId,
      isDeleted: { $ne: true },
      isActive: { $ne: false },
    }).session(session);
    if (byObjectId) return byObjectId;
  }
  if (parsedId.numeric != null) {
    return ProductModel.findOne({
      clientId: parsedId.numeric,
      isDeleted: { $ne: true },
      isActive: { $ne: false },
    }).session(session);
  }
  return null;
}

function canonicalPayloadHash(payload) {
  const items = (payload.items || []).map((i) => ({
    productId: String(i.productId || "").trim(),
    quantity: Number(i.quantity || 0),
  }));
  items.sort((a, b) => a.productId.localeCompare(b.productId));

  const canonical = {
    customerName: String(payload?.customer?.fullName || payload?.customer?.name || "").trim().toLowerCase(),
    customerPhone: String(payload?.customer?.phone || "").trim().replace(/\s+/g, ""),
    paymentMethod: String(payload?.paymentMethod?.id || payload?.paymentMethod || "").trim().toLowerCase(),
    items,
  };

  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

// In-memory test store fallback for unit tests when MongoDB is not running
const testIdempotencyStore = new Map();

export function __resetIdempotencyStoreForTests() {
  testIdempotencyStore.clear();
}

export async function createOrderFromRequest(payload, context = {}, deps = {}) {
  const ProductModel = deps.ProductModel || Product;
  const OrderModel = deps.OrderModel || Order;
  const IdempotencyModel = deps.IdempotencyModel || IdempotencyKey;
  const startSession = deps.startSession || mongoose.startSession.bind(mongoose);

  // PCI-DSS Guard: Raw card details in payload are strictly rejected and NEVER logged
  if (
    payload?.cardNumber ||
    payload?.card_number ||
    payload?.cvv ||
    payload?.expiryDate ||
    payload?.cardDetails
  ) {
    throw new OrderError(
      400,
      "Doğrudan kredi kartı bilgisi kabul edilmemektedir. Lütfen 'cash' veya 'card' kapıda ödeme yöntemini seçiniz.",
      "INSECURE_CARD_PAYLOAD"
    );
  }

  const isGuest = Boolean(context.isGuest);
  const userId = context.userId ? String(context.userId) : null;
  const idempotencyKey = context.idempotencyKey || payload.idempotencyKey || null;
  const scopeKey = userId ? `user:${userId}` : `guest:${payload?.customer?.phone || "anon"}`;
  const requestHash = canonicalPayloadHash(payload);

  // 1. Persistent Idempotency Check
  if (idempotencyKey) {
    if (mongoose.connection.readyState === 1) {
      const existingKeyDoc = await IdempotencyModel.findOne({
        key: idempotencyKey,
      });

      if (existingKeyDoc) {
        if (existingKeyDoc.requestHash !== requestHash) {
          throw new OrderError(
            409,
            "Bu idempotency anahtarı farklı bir sipariş isteği için zaten kullanılmış.",
            "IDEMPOTENCY_CONFLICT"
          );
        }
        if (existingKeyDoc.status === "completed" && existingKeyDoc.responseBody) {
          return existingKeyDoc.responseBody;
        }
        if (existingKeyDoc.status === "pending") {
          throw new OrderError(
            409,
            "Bu sipariş işlemi şu anda işleniyor. Lütfen bekleyiniz.",
            "ORDER_IN_PROGRESS"
          );
        }
      }
    } else if (APP_ENV === "test") {
      const cached = testIdempotencyStore.get(idempotencyKey);
      if (cached) {
        if (cached.requestHash !== requestHash) {
          throw new OrderError(
            409,
            "Bu idempotency anahtarı farklı bir sipariş isteği için zaten kullanılmış.",
            "IDEMPOTENCY_CONFLICT"
          );
        }
        return cached.responseBody;
      }
    }
  }

  const customerSource = payload?.customer || {};
  const deliverySource = payload?.delivery || payload?.customer || {};

  const customerName = normalizeString(customerSource.fullName || customerSource.name || "", 100, {
    required: true,
    field: "fullName",
  });
  const customerPhone = normalizePhone(customerSource.phone);
  const customerEmail = normalizeString(customerSource.email || "", 120);
  const addressTitle = normalizeString(deliverySource.title || "", 80);
  const addressDetail = normalizeString(deliverySource.detail || "", 500, {
    required: true,
    field: "addressDetail",
  });
  const addressNote = normalizeString(deliverySource.note || "", 300);
  const couponCode = normalizeString(payload?.couponCode || "", 50);
  const paymentMethod = normalizePaymentMethod(payload?.paymentMethod);

  const rawItems = Array.isArray(payload?.items) ? payload.items : [];
  if (!rawItems.length) throw new OrderError(400, "Sepet boş olamaz.", "VALIDATION_ERROR");

  // 2. Aggregate duplicate item lines (normalizing ObjectId string and numeric IDs)
  const aggregatedItemsMap = new Map();
  for (const item of rawItems) {
    const rawId = String(item?.productId ?? "").trim();
    if (!rawId) throw new OrderError(400, "Geçersiz ürün kimliği.", "VALIDATION_ERROR");

    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new OrderError(400, "quantity 1-50 aralığında bir tam sayı olmalıdır.", "VALIDATION_ERROR");
    }

    aggregatedItemsMap.set(rawId, (aggregatedItemsMap.get(rawId) || 0) + qty);
  }

  // Pre-insert pending idempotency key to block race conditions across instances
  let idempotencyDoc = null;
  if (idempotencyKey && mongoose.connection.readyState === 1) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    try {
      idempotencyDoc = await IdempotencyModel.create({
        key: idempotencyKey,
        userId,
        scope: scopeKey,
        requestHash,
        status: "pending",
        expiresAt,
      });
    } catch (err) {
      // If duplicate key error occurs, poll briefly for the in-flight transaction to finish
      if (err.code === 11000) {
        for (let attempt = 0; attempt < 25; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 80));
          const completedKeyDoc = await IdempotencyModel.findOne({ key: idempotencyKey });
          if (completedKeyDoc) {
            if (completedKeyDoc.requestHash !== requestHash) {
              throw new OrderError(409, "Bu idempotency anahtarı farklı bir sipariş isteği için zaten kullanılmış.", "IDEMPOTENCY_CONFLICT");
            }
            if (completedKeyDoc.status === "completed" && completedKeyDoc.responseBody) {
              return completedKeyDoc.responseBody;
            }
          }
        }
        throw new OrderError(409, "Bu sipariş isteği şu anda işleniyor veya tamamlandı.", "ORDER_IN_PROGRESS");
      }
      throw err;
    }
  }

  let session = null;
  let createdOrder = null;

  try {
    if (mongoose.connection.readyState === 1) {
      session = await startSession();
      await session.withTransaction(async () => {
        const orderItems = [];
        let subtotalCents = 0;

        for (const [rawProductId, totalQuantity] of aggregatedItemsMap.entries()) {
          const parsedProductId = parseProductId(rawProductId);
          const product = await loadProduct(ProductModel, parsedProductId, session);

          if (!product || product.isDeleted || product.isActive === false) {
            throw new OrderError(404, `Ürün bulunamadı veya satışta değil: ${rawProductId}`, "PRODUCT_NOT_FOUND");
          }

          // Price validation: reject negative, NaN, or non-finite prices
          const regularPrice = Number(product.price);
          if (!Number.isFinite(regularPrice) || regularPrice < 0) {
            throw new OrderError(500, `Ürün fiyatı geçersiz: ${product.name}`, "INVALID_PRODUCT_PRICE");
          }

          // Effective price calculation matching mobile logic exactly: salePrice < price
          let effectiveUnitAmount = regularPrice;
          if (product.saleEnabled && Number.isFinite(Number(product.salePrice))) {
            const salePrice = Number(product.salePrice);
            if (salePrice > 0 && salePrice < regularPrice) {
              effectiveUnitAmount = salePrice;
            }
          }

          const unitPriceCents = toCents(effectiveUnitAmount);
          const lineTotalCents = unitPriceCents * totalQuantity;

          // Görev 8: True conditional atomic stock decrement
          const updatedProduct = await ProductModel.findOneAndUpdate(
            {
              _id: product._id,
              stock: { $gte: totalQuantity },
              isDeleted: { $ne: true },
              isActive: { $ne: false },
            },
            {
              $inc: { stock: -totalQuantity },
            },
            { new: true, session }
          );

          if (!updatedProduct) {
            throw new OrderError(
              409,
              `${product.name} için stok yetersiz (talep: ${totalQuantity}, mevcut: ${product.stock ?? 0}).`,
              "OUT_OF_STOCK"
            );
          }

          orderItems.push({
            productId: product._id?.toString?.() || parsedProductId.raw,
            name: product.name,
            unitPrice: fromCents(unitPriceCents),
            quantity: totalQuantity,
            totalLinePrice: fromCents(lineTotalCents),
          });

          subtotalCents += lineTotalCents;
        }

        const discountCents = 0;
        const totalCents = Math.max(0, subtotalCents - discountCents);

        const orderDocs = await OrderModel.create(
          [
            {
              userId,
              isGuest,
              idempotencyKey,
              customerName,
              customerPhone,
              customerEmail,
              addressTitle,
              addressDetail,
              addressNote,
              paymentMethod,
              couponCode,
              items: orderItems,
              subtotal: fromCents(subtotalCents),
              discount: fromCents(discountCents),
              total: fromCents(totalCents),
              status: "pending",
            },
          ],
          { session }
        );

        [createdOrder] = orderDocs;
      });
    } else {
      // Test environment simulation without live MongoDB replica set
      const orderItems = [];
      let subtotalCents = 0;

      for (const [rawProductId, totalQuantity] of aggregatedItemsMap.entries()) {
        const parsedProductId = parseProductId(rawProductId);
        const product = await loadProduct(ProductModel, parsedProductId, null);

        if (!product || product.isDeleted || product.isActive === false) {
          throw new OrderError(404, `Ürün bulunamadı veya satışta değil: ${rawProductId}`, "PRODUCT_NOT_FOUND");
        }

        const currentStock = Number(product.stock ?? 0);
        if (currentStock < totalQuantity) {
          throw new OrderError(409, `${product.name} için stok yetersiz (kalan: ${currentStock}).`, "OUT_OF_STOCK");
        }

        const regularPrice = Number(product.price);
        if (!Number.isFinite(regularPrice) || regularPrice < 0) {
          throw new OrderError(500, `Ürün fiyatı geçersiz: ${product.name}`, "INVALID_PRODUCT_PRICE");
        }

        let effectiveUnitAmount = regularPrice;
        if (product.saleEnabled && Number.isFinite(Number(product.salePrice))) {
          const salePrice = Number(product.salePrice);
          if (salePrice > 0 && salePrice < regularPrice) {
            effectiveUnitAmount = salePrice;
          }
        }

        const unitPriceCents = toCents(effectiveUnitAmount);
        const lineTotalCents = unitPriceCents * totalQuantity;

        product.stock = currentStock - totalQuantity;
        if (product.save) {
          await product.save();
        }

        orderItems.push({
          productId: product._id?.toString?.() || parsedProductId.raw,
          name: product.name,
          unitPrice: fromCents(unitPriceCents),
          quantity: totalQuantity,
          totalLinePrice: fromCents(lineTotalCents),
        });

        subtotalCents += lineTotalCents;
      }

      const discountCents = 0;
      const totalCents = Math.max(0, subtotalCents - discountCents);

      const doc = {
        id: `ord-${Date.now()}`,
        _id: `ord-${Date.now()}`,
        userId,
        isGuest,
        idempotencyKey,
        customerName,
        customerPhone,
        customerEmail,
        addressTitle,
        addressDetail,
        addressNote,
        paymentMethod,
        couponCode,
        items: orderItems,
        subtotal: fromCents(subtotalCents),
        discount: fromCents(discountCents),
        total: fromCents(totalCents),
        status: "pending",
      };

      if (OrderModel.create) {
        const [saved] = await OrderModel.create([doc]);
        createdOrder = saved || doc;
      } else {
        createdOrder = doc;
      }
    }
  } catch (error) {
    // If order failed, mark idempotency record failed so client can retry
    if (idempotencyDoc) {
      await IdempotencyModel.updateOne(
        { _id: idempotencyDoc._id },
        { $set: { status: "failed" } }
      ).catch(() => {});
    }
    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }

  const result = {
    id: createdOrder.id || createdOrder._id?.toString?.(),
    summary: {
      subtotal: createdOrder.subtotal,
      discount: createdOrder.discount,
      total: createdOrder.total,
      itemCount: createdOrder.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
      isGuest: createdOrder.isGuest,
    },
  };

  // Mark idempotency completed with response
  if (idempotencyKey) {
    if (mongoose.connection.readyState === 1 && idempotencyDoc) {
      await IdempotencyModel.updateOne(
        { _id: idempotencyDoc._id },
        {
          $set: {
            status: "completed",
            responseBody: result,
          },
        }
      ).catch(() => {});
    } else if (APP_ENV === "test") {
      testIdempotencyStore.set(idempotencyKey, {
        requestHash,
        responseBody: result,
      });
    }
  }

  return result;
}

/**
 * Görev 8: Sipariş İptali ve Tek Seferlik Atomik Stok İadesi
 * Teslim edilmiş siparişler iptal edilemez. Zaten iptal edilmiş siparişin stokları mükerrer iade edilmez.
 */
export async function cancelOrderAndRestock(orderId, deps = {}) {
  const ProductModel = deps.ProductModel || Product;
  const OrderModel = deps.OrderModel || Order;
  const startSession = deps.startSession || mongoose.startSession.bind(mongoose);

  if (mongoose.connection.readyState === 1) {
    const session = await startSession();
    try {
      let cancelledOrder = null;
      await session.withTransaction(async () => {
        const order = await OrderModel.findById(orderId).session(session);
        if (!order) {
          throw new OrderError(404, "Sipariş bulunamadı.", "ORDER_NOT_FOUND");
        }

        if (order.status === "cancelled") {
          throw new OrderError(400, "Sipariş zaten iptal edilmiş.", "ALREADY_CANCELLED");
        }

        if (order.status === "delivered") {
          throw new OrderError(400, "Teslim edilmiş siparişler iptal edilemez.", "DELIVERED_CANNOT_BE_CANCELLED");
        }

        // Atomically transition status to cancelled
        order.status = "cancelled";
        order.cancelledAt = new Date();
        await order.save({ session });

        // Restock items atomically
        for (const item of order.items || []) {
          if (item.productId && item.quantity > 0) {
            await ProductModel.updateOne(
              { _id: item.productId },
              { $inc: { stock: item.quantity } },
              { session }
            );
          }
        }

        cancelledOrder = order;
      });

      return { success: true, order: cancelledOrder };
    } finally {
      await session.endSession();
    }
  }

  // Test mode fallback
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new OrderError(404, "Sipariş bulunamadı.", "ORDER_NOT_FOUND");
  }
  if (order.status === "cancelled") {
    throw new OrderError(400, "Sipariş zaten iptal edilmiş.", "ALREADY_CANCELLED");
  }
  if (order.status === "delivered") {
    throw new OrderError(400, "Teslim edilmiş siparişler iptal edilemez.", "DELIVERED_CANNOT_BE_CANCELLED");
  }

  order.status = "cancelled";
  if (order.save) await order.save();

  for (const item of order.items || []) {
    const p = await ProductModel.findById(item.productId);
    if (p) {
      p.stock = (p.stock || 0) + item.quantity;
      if (p.save) await p.save();
    }
  }

  return { success: true, order };
}

export function handleOrderError(error, res, next) {
  if (error instanceof OrderError) {
    return res.status(error.status).json({ message: error.message, error: error.error });
  }
  return next(error);
}
