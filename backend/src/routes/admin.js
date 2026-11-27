import express from "express";
import { AdminAuth } from "../middleware/userAuth.js";
import { Order } from "../models/order.js";
import { cancelOrderAndRestock } from "../services/orders.js";

const router = express.Router();

router.use(AdminAuth);

// GET /admin/api/me - Admin auth health check
router.get("/me", (req, res) => {
  return res.json({ ok: true, adminId: req.user.userId, role: req.user.role });
});

// GET /admin/api/orders - View all orders
router.get("/orders", async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.status && typeof req.query.status === "string") {
      query.status = req.query.status.trim();
    }

    const [orders, total] = await Promise.all([
      Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Order.countDocuments(query),
    ]);

    return res.json({
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// GET /admin/api/orders/:id - Single order details
router.get("/orders/:id", async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: "Sipariş bulunamadı.", error: "ORDER_NOT_FOUND" });
    }
    return res.json({ data: order });
  } catch (error) {
    return next(error);
  }
});

// PUT /admin/api/orders/:id/status - Update order status
router.put("/orders/:id/status", async (req, res, next) => {
  try {
    const { status } = req.body || {};
    const validStatuses = ["pending", "processing", "shipped", "delivered", "cancelled"];

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({
        message: `Geçersiz sipariş durumu. Geçerli durumlar: ${validStatuses.join(", ")}`,
        error: "INVALID_STATUS",
      });
    }

    if (status === "cancelled") {
      const result = await cancelOrderAndRestock(req.params.id);
      return res.json({ data: result.order, message: "Sipariş iptal edildi ve stoklar iade edildi." });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: "Sipariş bulunamadı.", error: "ORDER_NOT_FOUND" });
    }

    if (order.status === "cancelled") {
      return res.status(400).json({ message: "İptal edilmiş bir siparişin durumu değiştirilemez.", error: "ALREADY_CANCELLED" });
    }

    order.status = status;
    await order.save();

    return res.json({ data: order });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message, error: error.error });
    }
    return next(error);
  }
});

// DELETE /admin/api/orders/:id - Cancel order with stock restock
router.delete("/orders/:id", async (req, res, next) => {
  try {
    const result = await cancelOrderAndRestock(req.params.id);
    return res.json({ message: "Sipariş iptal edildi ve stoklar iade edildi.", success: true, data: result.order });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message, error: error.error });
    }
    return next(error);
  }
});

export default router;
