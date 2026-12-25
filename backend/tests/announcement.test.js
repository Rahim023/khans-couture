import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { once } from "node:events";
import routes from "../routes/assetsRoutes.js";
import User from "../models/User.js";
import Asset from "../models/Assets.js";

test("Storefront announcement is public to read and admin-only to publish", async (t) => {
  process.env.JWT_SECRET = "local-test-fixture";
  let stored;
  t.mock.method(User, "findById", (id) => ({
    select: async () => ({ role: id }),
  }));
  t.mock.method(Asset, "findOne", () => ({ lean: async () => stored }));
  t.mock.method(Asset, "findOneAndUpdate", async (filter, update) => {
    assert.deepEqual(filter, { name: "default" });
    assert.deepEqual(Object.keys(update.$set), ["announcement"]);
    stored = update.$set;
  });
  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/announcement";
  const put = (role, data) =>
    fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(role
          ? {
              Authorization:
                "Bearer " + jwt.sign({ id: role }, process.env.JWT_SECRET),
            }
          : {}),
      },
      body: JSON.stringify(data),
    });
  const payload = { text: "Winter edit", visible: false };
  assert.equal((await (await fetch(url)).json()).visible, true);
  assert.equal((await put(null, payload)).status, 401);
  assert.equal((await put("user", payload)).status, 403);
  for (const invalid of [
    { text: " " },
    { text: "x".repeat(121) },
    { visible: "false" },
    { text: "x\ny" },
  ]) {
    assert.equal((await put("admin", { ...payload, ...invalid })).status, 400);
  }
  assert.equal(stored, undefined);
  assert.equal((await put("admin", payload)).status, 200);
  assert.deepEqual(await (await fetch(url)).json(), payload);
});
