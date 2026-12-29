import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import { configureAccess, productionProblems } from "../config/production.js";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";
import { generateToken } from "../controllers/authController.js";
import User from "../models/User.js";
import { createCustomOrder } from "../controllers/customOrderController.js";

const config = {
  NODE_ENV: "production",
  JWT_SECRET: randomUUID(),
  ALLOWED_ORIGINS: "https://shop.example, https://www.shop.example",
};

test("production rejects incomplete access settings before startup", () => {
  assert.deepEqual(productionProblems(config), []);
  for (const field of [
    { ALLOWED_ORIGINS: "" },
    { ALLOWED_ORIGINS: "*" },
    { ALLOWED_ORIGINS: "http://shop.example" },
    { ALLOWED_ORIGINS: "https://shop.example/path" },
    { JWT_SECRET: "short" },
    { ENABLE_DEMO_DATA: "true" },
    { TRUST_PROXY_HOPS: "true" },
  ])
    assert.throws(() => configureAccess(express(), { ...config, ...field }));
  assert.doesNotThrow(() =>
    configureAccess(express(), { NODE_ENV: "development" }),
  );
});

test("private routes require a valid session and current admin permissions", async (t) => {
  const app = express();
  configureAccess(app, config);
  app.get("/api/private", protect, requireAdmin, (_req, res) =>
    res.sendStatus(200),
  );
  app.use((error, req, res, next) => res.sendStatus(error.status || 500));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const old = process.env.JWT_SECRET;
  process.env.JWT_SECRET = config.JWT_SECRET;
  t.after(() => {
    if (old === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = old;
  });
  let account = { role: "customer", sessionVersion: 2 };
  t.mock.method(User, "findById", () => ({
    select: async () => {
      if (!account) throw Error("Database unavailable");
      return account;
    },
  }));
  const url = "http://127.0.0.1:" + server.address().port + "/api/private";
  const get = (authorization, origin = "https://shop.example") =>
    fetch(url, { headers: { authorization, origin } });
  const token = "Bearer " + generateToken("customer", 2);
  assert.equal((await get(token, "https://other.example")).status, 403);
  assert.equal((await get("")).status, 401);
  assert.equal(
    (await get("Bearer " + generateToken("customer", 1))).status,
    401,
  );
  assert.equal((await get(token)).status, 403);
  account.role = "admin";
  const ok = await get(token);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal(
    ok.headers.get("access-control-allow-origin"),
    "https://shop.example",
  );
  account = null;
  assert.equal((await get(token)).status, 503);
});

test("legacy guest custom orders keep admin identities separate", async (t) => {
  t.mock.method(User, "findOne", async () => ({ role: "admin" }));
  const response = {
    status(n) {
      this.code = n;
      return this;
    },
    json(body) {
      this.body = body;
    },
  };
  await createCustomOrder({ body: { email: "owner@example.test" } }, response);
  assert.equal(response.code, 400);
});
