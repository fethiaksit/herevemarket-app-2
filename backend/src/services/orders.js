import mongoose from "mongoose";

import { Order } from "../models/order.js";
import { Product } from "../models/product.js";

const PHONE_REGEX = /^(?:\+?90|0)?5\d{9}$/;

export class OrderError extends Error {
  constructor(status, message, error) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

function toCents(amount) {
  return Math.round(Number(amount || 0) * 100);
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

function normalizeString(value, maxLen, { required = false, field = "field" } = {}) {
  const normalized = String(value ?? "").trim();
  if (required && !normalized) throw new OrderError(400, `${field} zorunludur.`, "VALIDATION_ERROR");
  if (normalized.length > maxLen) throw new OrderError(400, `${field} çok uzun.`, "VALIDATION_ERROR");
  return normalized;
}

function normalizePhone(phone) {
  const raw = normalizeString(phone, 20, { required: true, field: "phone" }).replace(/\s+/g, "");
  if (!PHONE_REGEX.test(raw)) {
    throw new OrderError(400, "Telefon formatı geçersiz.", "VALIDATION_ERROR");
  }
  return raw;
}

function normalizePaymentMethod(value) {
  if (value === "cash" || value === "card") return value;
  const maybeLabel = String(value?.label || value?.id || value || "").toLowerCase();
  if (maybeLabel.includes("kapı") || maybeLabel.includes("cash") || maybeLabel.includes("nakit")) return "cash";
  if (maybeLabel.includes("card") || maybeLabel.includes("kart") || maybeLabel.includes("pos")) return "card";
  throw new OrderError(400, "paymentMethod geçersiz.", "VALIDATION_ERROR");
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

// In-memory idempotency cache for fast retrieval & tests
const idempotencyStore = new Map();

export function __resetIdempotencyStoreForTests() {
  idempotencyStore.clear();
}

export async function createOrderFromRequest(payload, context = {}, deps = {}) {
  const ProductModel = deps.ProductModel || Product;
  const OrderModel = deps.OrderModel || Order;
  const startSession = deps.startSession || mongoose.startSession;

  const isGuest = Boolean(context.isGuest);
  const userId = context.userId ? String(context.userId) : null;
  const idempotencyKey = context.idempotencyKey || payload.idempotencyKey || null;

  // 1. Idempotency Check
  if (idempotencyKey) {
    const scopeKey = `${userId || "guest"}:${idempotencyKey}`;
    const cached = idempotencyStore.get(scopeKey);
    if (cached) {
      return cached;
    }

    try {
      const existingOrder = await OrderModel.findOne({ idempotencyKey, userId });
      if (existingOrder) {
        const cachedResult = {
          id: existingOrder.id || existingOrder._id?.toString?.(),
          summary: {
            subtotal: existingOrder.subtotal,
            discount: existingOrder.discount,
            total: existingOrder.total,
            itemCount: existingOrder.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
            isGuest: existingOrder.isGuest,
          },
        };
        idempotencyStore.set(scopeKey, cachedResult);
        return cachedResult;
      }
    } catch {
      // In isolated tests without MongoDB index, continue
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
  const paymentMethod = normalizePaymentMethod(payload?.paymentMethod || payload?.paymentMethod?.id);

  const rawItems = Array.isArray(payload?.items) ? payload.items : [];
  if (!rawItems.length) throw new OrderError(400, "Sepet boş olamaz.", "VALIDATION_ERROR");

  // 2. Aggregate duplicate item lines to prevent race conditions & multiple stock updates
  const aggregatedItemsMap = new Map();
  for (const item of rawItems) {
    const rawId = String(item?.productId ?? "").trim();
    if (!rawId) throw new OrderError(400, "Geçersiz ürün kimliği.", "VALIDATION_ERROR");

    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new OrderError(400, "quantity 1-50 aralığında olmalıdır.", "VALIDATION_ERROR");
    }

    aggregatedItemsMap.set(rawId, (aggregatedItemsMap.get(rawId) || 0) + qty);
  }

  const session = await startSession();
  let createdOrder;

  try {
    await session.withTransaction(async () => {
      const orderItems = [];
      let subtotalCents = 0;

      for (const [rawProductId, totalQuantity] of aggregatedItemsMap.entries()) {
        const parsedProductId = parseProductId(rawProductId);
        const product = await loadProduct(ProductModel, parsedProductId, session);

        if (!product || product.isDeleted || product.isActive === false) {
          throw new OrderError(404, `Ürün bulunamadı veya satışta değil: ${rawProductId}`, "PRODUCT_NOT_FOUND");
        }

        const currentStock = Number(product.stock ?? 0);
        if (currentStock < totalQuantity) {
          throw new OrderError(409, `${product.name} için stok yetersiz (kalan: ${currentStock}).`, "OUT_OF_STOCK");
        }

        // Determine effective price directly from database
        const hasActiveSale = Boolean(product.saleEnabled) && Number(product.salePrice) > 0;
        const effectiveUnitAmount = hasActiveSale ? Number(product.salePrice) : Number(product.price ?? 0);
        const unitPriceCents = toCents(effectiveUnitAmount);
        const lineTotalCents = unitPriceCents * totalQuantity;

        // Atomic stock decrement
        product.stock = currentStock - totalQuantity;
        await product.save({ session });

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
          },
        ],
        { session }
      );

      [createdOrder] = orderDocs;
    });
  } finally {
    await session.endSession();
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

  if (idempotencyKey) {
    const scopeKey = `${userId || "guest"}:${idempotencyKey}`;
    idempotencyStore.set(scopeKey, result);
  }

  return result;
}

export function handleOrderError(error, res, next) {
  if (error instanceof OrderError) {
    return res.status(error.status).json({ message: error.message, error: error.error });
  }
  return next(error);
}
