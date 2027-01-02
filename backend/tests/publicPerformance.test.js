import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createReadCache } from "../services/publicReadCache.js";
import { catalogueQuery, searchQuery } from "../services/catalogueQuery.js";
import { featuredEdits } from "../services/featuredEdits.js";

test("1,000 concurrent identical catalogue reads share one loader", async () => {
  const cache = createReadCache();
  let dbReads = 0;
  const reads = Array.from({ length: 1000 }, () => cache.get("home", async () => {
    dbReads++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return { products: ["a", "b"] };
  }));
  const results = await Promise.all(reads);
  assert.equal(dbReads, 1);
  assert.equal(results.length, 1000);
  assert.ok(results.every(r => r.products.length === 2));
});

test("cache expiration, entry limit, retries and mutation invalidation", async () => {
  let clock = 100;
  const cache = createReadCache({ ttlMs: 10, maxEntries: 2, now: () => clock });
  let reads = 0;
  const load = () => ++reads;
  assert.equal(await cache.get("a", load), 1);
  assert.equal(await cache.get("a", load), 1);
  clock += 10;
  assert.equal(await cache.get("a", load), 2);
  await cache.get("b", load);
  await cache.get("c", load);
  assert.equal(await cache.get("a", load), 5);
  await assert.rejects(cache.get("error", () => { throw Error("offline"); }));
  assert.equal(await cache.get("error", load), 6);
  let release;
  const old = cache.get("a", load);
  assert.equal(await old, 5);
  cache.clear();
  const inFlight = cache.get("old", () => new Promise(resolve => { release = resolve; }));
  await Promise.resolve();
  cache.clear();
  assert.equal(await cache.get("old", () => "new"), "new");
  release("old");
  assert.equal(await inFlight, "old");
  assert.equal(await cache.get("old", load), "new");
});

test("bounded concurrency and no retained detail snapshots", async () => {
  const cache = createReadCache({ ttlMs: 0, maxPending: 2 });
  let release;
  const hold = () => new Promise(resolve => { release = resolve; });
  const a = cache.get("a", hold);
  const b = cache.get("b", () => 2);
  const again = cache.get("a", () => 99);
  await assert.rejects(cache.get("c", () => 3), { status: 503 });
  assert.equal(await b, 2);
  release(1);
  assert.equal(await a, 1);
  assert.equal(await again, 1);
  assert.equal(await cache.get("a", () => 4), 4);
});

test("catalogue rejects injection shapes, repeated parameters and expensive offsets", async () => {
  const app = express();
  app.get("/", (req, res) => {
    try { res.json(catalogueQuery(req.query)); }
    catch (error) { res.sendStatus(error.status || 500); }
  });
  for (const path of [
    "/?category[$ne]=x", "/?collection[$in][]=bridals",
    "/?category=a&category=b", "/?page=1.1", "/?page=999999", "/?limit=101",
    "/?sort=__proto__", "/?wedding[$ne]=true",
  ]) await request(app).get(path).expect(400);
  const normal = await request(app).get("/?section=bridal&collection=bridals&page=2&limit=100").expect(200);
  assert.deepEqual(normal.body.filter.$or, [
    {section:"wedding"}, {sections:"wedding"}, {Wedding:true}, {weddingSection:true},
  ]);
  assert.equal(normal.body.page, 2);
  assert.equal(catalogueQuery({ section: "__proto__" }).filter.$or.length, 2);
  const { literal } = searchQuery({ q: "a.*(b)+[x]" });
  assert.ok(new RegExp(literal, "i").test("a.*(b)+[x]"));
  assert.ok(!new RegExp(literal, "i").test("aaaaabx"));
  assert.throws(() => searchQuery({ q: { $ne: "" } }), {status: 400});
  assert.throws(() => searchQuery({ q: "x".repeat(81) }), {status: 400});
});

test("homepage retains four curated/sales-ranked products per section", () => {
  const products = Array.from({length: 20}, (_, i) => ({
    _id: String(i), title: "Hand embroidered bridal suit", productCode: "KC-" + i,
  }));
  const result = featuredEdits(products, { handPieces: "KC-19" }, ["19","18"]);
  assert.equal(result["New arrivals"].length, 4);
  assert.equal(result["Hand embroidered"][0]._id, "19");
  assert.equal(result["Best sellers"][0]._id, "19");
  assert.equal(result["Wedding edit"].length, 4);
  assert.ok(Object.values(result).every(items => items.length <= 4));
});

test("actual public product routes: compact home, literal search, private-field projection, fresh detail", async t => {
  const { default: Product } = await import("../models/Products.js");
  const { default: Order } = await import("../models/orders.js");
  const { default: router } = await import("../routes/productsRoutes.js");
  const { invalidatePublicReads } = await import("../services/publicReadCache.js");
  const prior = process.env.KC_INVENTORY_MODE;
  process.env.KC_INVENTORY_MODE = "mongo";
  t.after(() => {
    if (prior === undefined) delete process.env.KC_INVENTORY_MODE;
    else process.env.KC_INVENTORY_MODE = prior;
    invalidatePublicReads();
  });
  invalidatePublicReads();
  let value = 10;
  const products = Array.from({ length: 25 }, (_, i) => ({
    _id: "p" + i, title: "Hand embroidered bridal suit " + i,
    productCode: "KC-" + i, price: 1000, stock: 1,
    category: "Bridal", status: "published", cost: 12, supplier: "private",
  }));
  const makeQuery = (rows, onLean) => ({
    fields: "", max: 1000, offset: 0,
    select(fields) { this.fields = fields; return this; },
    sort() { return this; }, maxTimeMS() { return this; },
    skip(n) { this.offset = n; return this; },
    limit(n) { this.max = n; return this; },
    async lean() {
      onLean?.();
      const allowed = new Set(this.fields.split(" "));
      const projected = rows.slice(this.offset, this.offset + this.max).map(row =>
        Object.fromEntries(Object.entries(row).filter(([key]) => allowed.has(key)))
      );
      return projected;
    },
  });
  let scans = 0;
  let detailReads = 0;
  t.mock.method(Order, "aggregate", () => ({ option: async () => [] }));
  t.mock.method(Product, "find", (filter) => {
    if (filter._id?.$in) return makeQuery([]);
    const matches = filter.$or?.some(item => item.title instanceof RegExp) ?
      products.filter(p => filter.$or.some(item => Object.entries(item).some(([field, regex]) => regex.test(p[field] ?? "")))) : products;
    return makeQuery(matches, () => scans++);
  });
  t.mock.method(Product, "countDocuments", () => ({ maxTimeMS: async () => products.length }));
  t.mock.method(Product, "findOne", () => {
    const q = makeQuery([{ ...products[0], stock: value }], () => detailReads++);
    return { ...q, async lean() { return (await q.lean.call(this))[0]; } };
  });
  const app = express().use("/products", router);
  const home = await request(app).get("/products/home").set("Accept-Encoding", "gzip").expect("Content-Encoding", "gzip").expect(200);
  assert.equal(home.body.available, 25);
  assert.equal(home.body.edits["New arrivals"].length, 4);
  assert.ok(Object.values(home.body.edits).every(group => group.length <= 4));
  assert.equal(home.body.edits["New arrivals"][0].cost, undefined);
  assert.equal(home.body.edits["New arrivals"][0].supplier, undefined);
  await request(app).get("/products/home").expect(200);
  assert.equal(scans, 1);
  const server = await new Promise(resolve => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const endpoint = "http://127.0.0.1:" + server.address().port + "/products/home";
  const durations = [];
  const began = performance.now();
  for (let batch = 0; batch < 10; batch++) {
    await Promise.all(Array.from({ length: 100 }, async () => {
      const start = performance.now();
      const response = await fetch(endpoint);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).available, 25);
      durations.push(performance.now() - start);
    }));
  }
  durations.sort((a, b) => a - b);
  t.diagnostic("Mocked DB, local HTTP: 1,000 requests / 100 concurrent, p95 " +
    Math.round(durations[949]) + " ms, total " + Math.round(performance.now() - began) + " ms");
  assert.equal(durations.length, 1000);
  const search = await request(app).get("/products/search?q=KC-1").expect(200);
  assert.ok(search.body.length <= 8);
  assert.ok(search.body.every(p => p.productCode.startsWith("KC-1")));
  assert.equal(search.body[0].price, undefined);
  await request(app).get("/products/search?q=.*").expect(200, []);
  assert.equal((await request(app).get("/products/p0").expect(200)).body.stock, 10);
  value = 9;
  assert.equal((await request(app).get("/products/p0").expect(200)).body.stock, 9);
  assert.equal(detailReads, 2);
  await request(app).get("/products?category[$ne]=Bridal").expect(400);
});
