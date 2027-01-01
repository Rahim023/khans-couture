import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import pg from "pg";
import cloudinary from "cloudinary";
import Product from "../models/Products.js";
import Sequence from "../models/Sequence.js";
import { saveJsonEntry } from "../controllers/intake.js";

// Exercise the real intake handler and inventory SQL generation, with isolated
// database/Cloudinary doubles. Never connect to a live store from a unit test.
test("JSON intake resumes existing collection counters, opens stock, and retries without duplicates", async (t) => {
  const env = {
    KC_INVENTORY_MODE: "postgres",
    DATABASE_URL: "postgresql://test:test@localhost:1/test",
    CLOUDINARY_CLOUD_NAME: "testcloud",
    CLOUDINARY_API_KEY: "test",
    CLOUDINARY_API_SECRET: "test",
  };
  const previous = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const counters = new Map([["product-KC-BR-", 7], ["product-KC-LP-", 20]]);
  const products = new Map([
    ["existing", { _id: "existing", productCode: "KC-BR-0008" }],
    ["legacy", { _id: "legacy", productCode: "KC-BR-27010101" }],
    ["36ee8f27-188d-4e96-9b8d-7e170e67e2ac", { productCode: "KC-BR-27010102" }],
  ]);
  const jobs = new Map();
  const refs = new Map();
  const variants = [];
  const balances = [];
  const movements = [];
  let verified = 0;
  const result = rows => ({ rows, rowCount: rows.length });
  const client = {
    async query(sql, args = []) {
      if (/^(BEGIN|COMMIT|ROLLBACK|SELECT pg_advisory)/.test(sql)) return result([]);
      if (sql.includes("UNION ALL SELECT")) {
        return result([...refs.values()].some(r => r.code === args[0]) || variants.some(v => args[1].includes(v.sku)) ? [{}] : []);
      }
      if (sql.startsWith('SELECT id FROM "ProductReference"')) {
        return result(refs.has(args[0]) ? [refs.get(args[0])] : []);
      }
      if (sql.startsWith('INSERT INTO "ProductReference"')) {
        if (!refs.has(args[1])) refs.set(args[1], { id: args[0], code: args[2], price: args[7], cost: undefined });
        return result([refs.get(args[1])]);
      }
      if (sql.startsWith('SELECT size,colour')) return result(variants.filter(v => v.reference === args[0]));
      if (sql.startsWith('INSERT INTO "ProductVariant"')) {
        variants.push({ reference: args[1], sku: args[2], size: args[4], colour: args[5] });
        return result([]);
      }
      if (sql.startsWith('INSERT INTO "Inventory"')) {
        balances.push(args[3]);
        return result([]);
      }
      if (sql.startsWith('INSERT INTO "StockMovement"')) {
        movements.push(args[2]);
        return result([]);
      }
      if (sql.startsWith('UPDATE "ProductReference"')) {
        refs.get(args[1]).cost = args[0];
        return result([]);
      }
      throw Error("Unexpected SQL: " + sql);
    },
    release() {},
  };
  t.mock.method(pg.Pool.prototype, "connect", async () => client);
  t.mock.method(Sequence, "findByIdAndUpdate", async key => {
    const value = (counters.get(key) || 0) + 1;
    counters.set(key, value);
    return { value };
  });
  t.mock.method(mongoose.model("CatalogueSetting"), "findById", () => ({ lean: async () => null }));
  t.mock.method(Product, "exists", async query => query._id ? products.has(query._id) : [...products.values()].some(p => p.productCode === query.productCode));
  t.mock.method(Product, "updateOne", async (filter, update) => {
    if (!products.has(filter._id)) products.set(filter._id, update.$setOnInsert);
  });
  const Job = mongoose.model("ProductIntake");
  t.mock.method(Job, "findById", async key => jobs.get(key));
  t.mock.method(Job, "create", async job => { jobs.set(job._id, job); return job; });
  t.mock.method(Job, "updateOne", async (filter, update) => Object.assign(jobs.get(filter._id), update.$set));
  t.mock.method(cloudinary.v2.api, "resource", async publicId => {
    verified++;
    return { public_id: publicId, secure_url: "https://res.cloudinary.com/testcloud/image/upload/v123/" + publicId + ".webp" };
  });

  function product(title, collection, extra = {}) {
    const publicId = "khans_couture/products/" + title;
    return {
      title, category: "Suit", collections: [collection], productCode: "IGNORED",
      status: "published", price: 0, stock: 0,
      images: [{ publicId, url: "https://res.cloudinary.com/testcloud/image/upload/v123/" + publicId + ".webp" }],
      ...extra,
    };
  }
  async function submit(product, admin = "admin") {
    const response = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { this.data = data; return this; },
    };
    await saveJsonEntry({ user: { _id: admin }, body: { product } }, response);
    return response;
  }
  const first = product("Noor", "bridals");
  const one = await submit(first);
  assert.equal(one.statusCode, 200, JSON.stringify(one.data));
  assert.equal(one.data.code, "KC-BR-0009"); // 0008 is already occupied
  assert.deepEqual(one.data.skus, ["KC-BR-0009"]);
  assert.equal(products.get(one.data.id).status, "draft");
  assert.deepEqual(balances, [0]);
  assert.deepEqual(movements, [0]);
  assert.equal(refs.get(one.data.id).cost, null);
  assert.equal(refs.get(one.data.id).price, 0);
  assert.equal((await submit(first, "another-admin")).data.id, one.data.id);
  assert.equal(verified, 1);
  assert.equal(balances.length, 1);

  const two = await submit(product("Gul", "bridals", { sizes: ["M", "L"] }));
  assert.equal(two.statusCode, 200, JSON.stringify(two.data));
  assert.equal(two.data.code, "KC-BR-0010");
  assert.deepEqual(two.data.skus, ["KC-BR-0010-01", "KC-BR-0010-02"]);
  const three = await submit(product("Luxury", "luxury-pret"));
  assert.equal(three.data.code, "KC-LP-0021");
  assert.deepEqual(balances, [0, 0, 0, 0]);
  assert.equal((await submit(product("Existing", "bridals", { _id: "36ee8f27-188d-4e96-9b8d-7e170e67e2ac" }))).statusCode, 409);
  assert.equal(counters.get("product-KC-BR-"), 10);
});
