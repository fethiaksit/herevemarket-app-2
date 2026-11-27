import express from "express";

import { createIpRateLimiter } from "../middleware/rateLimit.js";
import { createOrderFromRequest, handleOrderError } from "../services/orders.js";
import { RATE_LIMITS } from "../config/env.js";

const router = express.Router();
const guestOrderLimiter = createIpRateLimiter({
  windowMs: RATE_LIMITS.guestOrderWindowMs,
  max: RATE_LIMITS.guestOrderMax,
});

router.post("/orders", guestOrderLimiter, async (req, res, next) => {
  try {
    const idempotencyKey = req.headers["idempotency-key"] || req.body?.idempotencyKey;
    const result = await createOrderFromRequest(req.body ?? {}, { isGuest: true, userId: null, idempotencyKey });
    return res.status(201).json(result);
  } catch (error) {
    return handleOrderError(error, res, next);
  }
});

export default router;
