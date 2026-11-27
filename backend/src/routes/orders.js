import express from "express";

import { UserAuth } from "../middleware/userAuth.js";
import { createOrderFromRequest, handleOrderError } from "../services/orders.js";
import { Order } from "../models/order.js";

const router = express.Router();

router.post("/", UserAuth, async (req, res, next) => {
  try {
    const payload = req.body ?? {};
    const customer = payload.customer || {};

    if (!customer.fullName) {
      customer.fullName = req.user?.email ? req.user.email.split("@")[0] : "Müşteri";
    }

    if (!customer.phone) {
      customer.phone = "05550000000";
    }

    const idempotencyKey = req.headers["idempotency-key"] || payload.idempotencyKey;

    const result = await createOrderFromRequest(
      { ...payload, customer },
      { isGuest: false, userId: req.user.userId, idempotencyKey }
    );
    return res.status(201).json(result);
  } catch (error) {
    return handleOrderError(error, res, next);
  }
});

// Security: In the legacy Go backend GET /orders was unauthenticated and leaked all customer data.
// Here we strictly protect it with UserAuth and only return the user's OWN orders.
router.get("/", UserAuth, async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ data: [] });
    }
    const orders = await Order.find({ userId: req.user.userId })
      .sort({ createdAt: -1 })
      .limit(50);
    return res.json({ data: orders });
  } catch (error) {
    return next(error);
  }
});

export default router;
