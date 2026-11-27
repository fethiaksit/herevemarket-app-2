import mongoose from "mongoose";

import { createApp } from "./app.js";
import {
  APP_ENV,
  DB_NAME,
  MONGO_URI,
  PORT,
  validateEnvironment,
} from "./config/env.js";

// Run security validation before anything else
validateEnvironment();

const app = createApp();

console.log(`[Startup] Initializing Her Eve Market Backend (Environment: ${APP_ENV})`);

mongoose
  .connect(MONGO_URI, {
    dbName: DB_NAME,
  })
  .then(() => {
    console.log(`[Database] Connected to MongoDB database: ${DB_NAME}`);
  })
  .catch((err) => {
    console.error("[Database] MongoDB connection failed:", err.message);
  });

app.listen(PORT, () => {
  console.log(`[Server] API listening on port ${PORT} (Environment: ${APP_ENV})`);
});
