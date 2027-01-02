import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fields } from "../services/productFields.js";
import {
  mode,
  record,
  recordBulk,
  detail,
  withStock,
  validateMovement,
  adjustedQuantity,
  database,
} from "../services/inventory.js";

test("Store defaults to Mongo and preserves existing stock", async () => {
  delete process.env.KC_INVENTORY_MODE;
  assert.equal(mode(), "mongo");
  assert.deepEqual(await withStock([{ stock: 3 }]), [{ stock: 3 }]);
});
test("Multi-collection products accept valid values and reject malformed data", () => {
  const input = {
    title: " Kurta ",
    category: "Kurta",
    collections: ["ready-to-wear", "luxury-pret"],
    price: "4599.50",
    stock: "7",
    trending: "false",
  };
  const validated = fields(input, true);
  assert.equal(validated.title, "Kurta");
  assert.equal(validated.price, 4599.5);
  assert.equal(validated.trending, false);
  assert.deepEqual(validated.collections, input.collections);
  for (const item of [
    { price: "" },
    { stock: -5 },
    { price: "NaN" },
    { stock: 1.2 },
    { collections: "misc" },
    { status: "hidden" },
  ])
    assert.throws(() => fields(item));
});
test("Stock checks reject invalid, stale and reserved counts", () => {
  const row = { quantity: "6.000", reserved: "2.000" };
  const sale = { type: "sale", expected: 6, quantity: 4 };
  assert.equal(adjustedQuantity(row, sale), 2);
  assert.throws(() => adjustedQuantity(row, { ...sale, quantity: 5 }));
  assert.throws(() => adjustedQuantity(row, { ...sale, expected: 9 }));
  assert.throws(() => validateMovement({ ...sale, quantity: 1.5 }));
  assert.throws(() => validateMovement({ ...sale, type: "unknown" }));
});

test(
  "PostgreSQL stock operations in a disposable schema",
  { skip: !process.env.KC_TEST_DATABASE_URL },
  async (t) => {
    const schema = "kc_test_" + randomUUID().replaceAll("-", "");
    const url = new URL(process.env.KC_TEST_DATABASE_URL);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.toString();
    process.env.KC_INVENTORY_MODE = "setup";
    const db = database();
    await db.query("CREATE SCHEMA " + schema);
    t.after(async () => {
      await db.query("DROP SCHEMA " + schema + " CASCADE");
      await db.end();
    });
    const ddl = await readFile(
      new URL(
        "../prisma/migrations/20261223_kc_v2_initial/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.query(ddl.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""));
    const p = { _id: "p1", title: "Kurta", price: 4200, stock: 55 };
    const op = {
      type: "opening",
      quantity: 4,
      sku: "KC-01-M",
      size: "M",
      colour: "Wine",
      reason: "Count",
      requestId: randomUUID(),
    };
    const { id } = await record(p, op, "admin");
    assert.equal((await withStock([p]))[0].stock, 55);
    await assert.rejects(
      record(p, { ...op, requestId: randomUUID() }, "admin"),
      /already exist/,
    );
    await record(
      p,
      {
        ...op,
        quantity: 2,
        sku: "KC-01-L",
        size: "L",
        requestId: randomUUID(),
      },
      "admin",
    );
    await assert.rejects(
      record({ ...p, _id: "p2" }, { ...op, requestId: randomUUID() }, "admin"),
      /Duplicate/,
    );
    assert.equal(
      (await db.query('SELECT * FROM "ProductReference"')).rowCount,
      1,
    );
    process.env.KC_INVENTORY_MODE = "postgres";
    await db.query('UPDATE "Inventory" SET reserved=1 WHERE id=$1', [id]);
    const [visible, unopened] = await withStock([p, { _id: "p2", stock: 17 }]);
    assert.equal(visible.stock, 5);
    assert.equal(unopened.stock, 0);
    assert.equal(visible.variants.length, 2);
    assert.equal(visible.variants[0].reserved, undefined);
    const sale = {
      type: "sale",
      quantity: 2,
      expected: 4,
      reason: "Receipt",
      id,
      requestId: randomUUID(),
    };
    await assert.rejects(
      record(p, { ...sale, quantity: 4 }, "admin"),
      /unreserved/,
    );
    const results = await Promise.allSettled([
      record(p, sale, "admin"),
      record(p, { ...sale, requestId: randomUUID() }, "admin"),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const sold = (
      await db.query("SELECT id FROM \"StockMovement\" WHERE type='sale'")
    ).rows[0].id;
    await assert.rejects(
      record(
        p,
        { ...sale, type: "purchase", expected: 2, requestId: sold },
        "admin",
      ),
      /Duplicate/,
    );
    assert.equal((await detail("p1")).history.length, 3);
    assert.equal((await withStock([p]))[0].stock, 3);
    await record(
      p,
      {
        ...sale,
        type: "correction",
        quantity: 8,
        expected: 2,
        requestId: randomUUID(),
      },
      "admin",
    );
    assert.equal((await withStock([p]))[0].stock, 9);
    const other = (await detail("p1")).rows.find(r=>r.id!==id);
    const batch={type:"purchase",reason:"Batch receipt",items:[
      {productId:"p1",id,expected:8,quantity:2,requestId:randomUUID()},
      {productId:"p1",id:other.id,expected:other.quantity,quantity:1,requestId:randomUUID()},
    ]};
    await recordBulk([p],batch,"admin");
    assert.equal((await withStock([p]))[0].stock,12);
    const before=await detail("p1");
    await assert.rejects(recordBulk([p],{...batch,items:batch.items.map((line,i)=>({...line,requestId:randomUUID(),expected:i===0?10:999}))},"admin"),/Stock changed/);
    assert.deepEqual(await detail("p1"),before);
  },
);
