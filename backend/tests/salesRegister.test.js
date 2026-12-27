import assert from "node:assert/strict";
import test from "node:test";
import {
  registerRow,
  saleMetrics,
  salesRegister,
} from "../services/salesRegister.js";

const d = {
  date: "2026-12-27T08:00Z",
  buyer: { name: "Test" },
  lines: [{ sku: "S", name: "Suit", qty: 2, net: 1300000 }],
  extra: 0,
  stitching: 0,
  billDiscount: 100000,
  total: 1260000,
  tax: 60000,
  paid: 260000,
  due: 1000000,
  payments: { Cash: 260000 },
};
const costs = { S: 400000 };
const credit = {
  key: "a",
  line: "item:0",
  type: "return",
  date: d.date,
  qty: 1,
};
test("item gross profit excludes tax and applies bill discounts once", () => {
  assert.deepEqual(saleMetrics(d, costs), { profit: 400000, quantity: 2 });
  assert.deepEqual(saleMetrics({ ...d, activity: [credit] }, costs), {
    profit: 200000,
    quantity: 1,
  });
  assert.deepEqual(
    saleMetrics({ ...d, activity: [credit, { ...credit, key: "b" }] }, costs),
    { profit: 0, quantity: 0 },
  );
});
test("replacement cost comes from the sale and is never estimated", () => {
  const exchange = {
    ...credit,
    type: "exchange",
    replacement: {
      sku: "V",
      name: "Velvet",
      qty: 1,
      unit: 800000,
      productId: "prod-v",
    },
  };
  const receipt = { ...d, activity: [exchange] };
  assert.equal(saleMetrics(receipt, costs).profit, null);
  exchange.costSnapshotPaise = 500000;
  const row = registerRow({
    snapshot: receipt,
    costs,
    products: { S: "prod-s" },
    status: "partially_returned",
    payment: "partial",
  });
  assert.equal(row.profit, 500000);
  assert.equal(row.quantity, 2);
  assert.equal(row.items[1].productId, "prod-v");
  assert.equal(row.items[0].productId, "prod-s");
  assert.equal(row.payment, "partial");
  assert.equal(row.status, "partially_returned");
  assert.equal(JSON.stringify(row).includes("costSnapshot"), false);
});
test("register rejects invalid values before touching the database", async () => {
  for (const q of [
    { from: "2026-02-30" },
    { from: "2026-12-20", to: "2026-12-19" },
    { offset: -1 },
    { method: "credit" },
    { state: "constructor" },
    { payment: ["paid"] },
  ])
    await assert.rejects(salesRegister(null, q), /valid|date/);
});
