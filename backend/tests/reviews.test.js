import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import reviews from "../routes/reviews.js";
import Product from "../models/Products.js";
import User from "../models/User.js";
import Order from "../models/orders.js";
import Review from "../models/Review.js";

test("review moderation, verification, privacy and ownership", async (t) => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "review-test";
  t.after(() => {
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  });
  const id = "a".repeat(24),
    admin = "b".repeat(24),
    other = "c".repeat(24),
    r = "d".repeat(24);
  t.mock.method(User, "findById", (uid) => ({
    select: async () => ({
      _id: uid,
      username: "Ayesha",
      role: uid === admin ? "admin" : "customer",
      emailVerified: true,
      email: "customer@example.test",
    }),
  }));
  t.mock.method(Product, "findOne", (q) => ({
    select: () => ({
      lean: async () => (q._id === "dress" ? { title: "Dress" } : null),
    }),
  }));
  t.mock.method(
    Order,
    "exists",
    async (q) =>
      q.user === id &&
      q.status === "Delivered" &&
      q["items.productId"] === "dress",
  );
  let row;
  const match = (q) => row && Object.entries(q).every(([k, v]) => row[k] === v);
  t.mock.method(Review, "create", async (data) => {
    if (row) throw Object.assign(Error(), { code: 11000 });
    const model = new Review(data);
    await model.validate();
    row = { ...model.toObject(), user: data.user, _id: r };
  });
  t.mock.method(Review, "find", (q) => ({
    select: (f) => ({
      sort() {
        return this;
      },
      skip() {
        return this;
      },
      limit() {
        return this;
      },
      maxTimeMS() { return this; },
      lean: async () =>
        match(q)
          ? [Object.fromEntries(f.split(" ").map((k) => [k, row[k]]))]
          : [],
    }),
  }));
  t.mock.method(Review, "countDocuments", (q) => ({ maxTimeMS: async () => (match(q) ? 1 : 0) }));
  t.mock.method(Review, "findOneAndUpdate", (q, p) => ({
    select: async () => {
      if (!match(q)) return null;
      Object.assign(row, p.$set);
      row.revision += p.$inc.revision;
      return row;
    },
  }));
  t.mock.method(Review, "deleteOne", async (q) => ({
    deletedCount: match(q) ? 1 : 0,
  }));
  const server = express()
    .use(express.json())
    .use("/reviews", reviews)
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const send = (path = "", user, body, method = body ? "POST" : "GET") =>
    fetch("http://127.0.0.1:" + server.address().port + "/reviews" + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(user
          ? {
              authorization:
                "Bearer " + jwt.sign({ id: user }, process.env.JWT_SECRET),
            }
          : {}),
      },
      body: JSON.stringify(body),
    });
  const input = {
    rating: 5,
    body: "Beautiful fit",
    productId: "dress",
    status: "published",
    user: admin,
    verified: false,
  };
  assert.equal((await send("", null, input)).status, 401);
  assert.equal((await send("", id, { ...input, rating: 6 })).status, 400);
  assert.equal(
    (await send("", id, { ...input, productId: "prod-khans-001" })).status,
    404,
  );
  assert.equal(
    (await send("", id, { ...input, photo: "data:image/svg+xml;base64,AAA" }))
      .status,
    400,
  );
  assert.equal(
    (await send("", id, { ...input, author: "Imposter", photo: sample }))
      .status,
    201,
  );
  assert.equal(row.user, id);
  assert.equal(row.verified, true);
  assert.equal(row.status, "pending");
  assert.equal((await send("", id, input)).status, 409);
  assert.equal((await (await send()).json()).total, 0);
  assert.equal((await (await send("/mine", id)).json()).total, 1);
  assert.equal((await (await send("/mine", other)).json()).total, 0);
  const approve = (user) =>
    send(
      "/admin/" + r,
      user,
      { status: "published", revision: 0, reply: "Thank you" },
      "PATCH",
    );
  assert.equal((await approve(id)).status, 403);
  assert.equal((await approve(admin)).status, 200);
  assert.equal((await approve(admin)).status, 409);
  const [result] = (await (await send("?productId=dress")).json()).items;
  assert.equal(result.user, undefined);
  assert.equal(result.author, "Ayesha");
  assert.match(result.photo, /^data:image\/jpeg;base64,/);
  assert.equal(result.reply, "Thank you");
  const edit = { ...input, id: r, revision: 1, rating: 3 };
  assert.equal((await send("", other, edit)).status, 409);
  assert.equal((await send("", id, edit)).status, 200);
  assert.equal(row.status, "pending");
  assert.equal(row.reply, "");
  assert.equal(row.photo, "");
  assert.equal((await send("/" + r, other, undefined, "DELETE")).status, 404);
  assert.equal((await send("/" + r, id, undefined, "DELETE")).status, 204);
});
const sample =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAAIAAgDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAVAQEBAAAAAAAAAAAAAAAAAAAGCP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AAeCKrf/2Q==";
