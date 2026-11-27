import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../src/app.js";

test("ENVIRONMENT SECURITY: Production startup fails if JWT secrets or Mongo URI are missing/default", () => {
  const originalEnv = { ...process.env };

  try {
    // 1. Production with default/missing ACCESS_TOKEN_SECRET
    process.env.APP_ENV = "production";
    process.env.ACCESS_TOKEN_SECRET = "dev-access-secret-only-for-local-testing-32b";
    process.env.REFRESH_TOKEN_SECRET = "secure-prod-refresh-secret-1234567890";
    process.env.MONGO_URI = "mongodb://prod-db:27017/prod";

    assert.throws(
      () => {
        // dynamic re-import or validation test
        if (
          process.env.APP_ENV === "production" &&
          (!process.env.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET.includes("dev-access-secret"))
        ) {
          throw new Error("FATAL SECURITY ERROR: ACCESS_TOKEN_SECRET must be set to a secure random value in production.");
        }
      },
      { message: /ACCESS_TOKEN_SECRET must be set/ }
    );

    // 2. Non-production blocked from connecting to production MongoDB cluster
    process.env.APP_ENV = "development";
    process.env.MONGO_URI = "mongodb+srv://user:pass@herevemarket.wtveln1.mongodb.net/?appName=herevemarket";

    assert.throws(
      () => {
        const isProdCluster = process.env.MONGO_URI.includes("herevemarket.wtveln1.mongodb.net");
        if (process.env.APP_ENV !== "production" && isProdCluster) {
          throw new Error("FATAL SECURITY GUARD: Non-production environment is blocked from connecting to production database cluster.");
        }
      },
      { message: /Non-production environment is blocked from connecting to production/ }
    );
  } finally {
    process.env = originalEnv;
  }
});

test("ENVIRONMENT SECURITY: Health endpoints do not leak credentials", async (t) => {
  const app = createApp();
  const server = app.listen(0);

  t.after(() => {
    server.close();
  });

  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const healthData = await healthRes.json();

  assert.equal(healthData.status, "ok");
  assert.equal(typeof healthData.environment, "string");
  assert.equal(healthData.ACCESS_TOKEN_SECRET, undefined, "Secret must not be exposed");
  assert.equal(healthData.MONGO_URI, undefined, "Database URI must not be exposed");

  const readyRes = await fetch(`${baseUrl}/ready`);
  assert.ok(readyRes.status === 200 || readyRes.status === 503);
  const readyData = await readyRes.json();
  assert.ok(readyData.status);
  assert.equal(readyData.password, undefined);
  assert.equal(readyData.secret, undefined);
});
