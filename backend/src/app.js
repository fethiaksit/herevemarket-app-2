import express from "express";
import cors from "cors";
import mongoose from "mongoose";

import { APP_ENV, CORS_ALLOWED_ORIGINS, IS_PROD } from "./config/env.js";
import categoriesRouter from "./routes/categories.js";
import productsRouter from "./routes/products.js";
import authRouter from "./routes/auth.js";
import userRouter from "./routes/user.js";
import ordersRouter from "./routes/orders.js";
import publicOrdersRouter from "./routes/publicOrders.js";
import adminRouter from "./routes/admin.js";

export function createApp() {
  const app = express();

  // CORS Configuration
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow mobile requests without Origin header or allowed domains
        if (!origin || CORS_ALLOWED_ORIGINS.includes(origin) || !IS_PROD) {
          return callback(null, true);
        }
        return callback(new Error("CORS policy violation"), false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    })
  );

  // Security: Body parser limit (100kb to prevent payload denial-of-service)
  app.use(express.json({ limit: "100kb" }));

  // Health and Readiness checks (No sensitive configuration leaked)
  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      environment: APP_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/ready", (_req, res) => {
    const isDbConnected = mongoose.connection.readyState === 1;
    if (isDbConnected) {
      return res.status(200).json({ status: "ready" });
    }
    return res.status(503).json({ status: "not_ready", message: "Database connection not ready" });
  });

  // Application Routes
  app.use("/products", productsRouter);
  app.use("/categories", categoriesRouter);
  app.use("/auth", authRouter);
  app.use("/user", userRouter);
  app.use("/orders", ordersRouter);
  app.use("/public", publicOrdersRouter);
  app.use("/admin/api", adminRouter);

  // 404 Handler
  app.use((req, res) => {
    res.status(404).json({ message: "İstenen kaynak bulunamadı.", error: "NOT_FOUND" });
  });

  // Central Error Handler
  app.use((error, _req, res, _next) => {
    if (!IS_PROD) {
      console.error("[ServerError]", error);
    }
    res.status(error.status || 500).json({
      message: error.message || "Sunucu hatası oluştu.",
      error: error.error || "INTERNAL_SERVER_ERROR",
    });
  });

  return app;
}
