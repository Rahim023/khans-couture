import test from "node:test";
import assert from "node:assert/strict";
import { series, leaders } from "./salesSeries.mjs";

const day = "2026-12-27",
  product = "KC12";
const report = {
  start: "2026-12-18",
  end: day,
  lines: [
    { day, product, qty: 3, net: 30000, time: "09:00:00" },
    { day, product, qty: -1, net: -10000, time: "23:59:59" },
  ],
  website: {
    sales: [
      { day, time: "08:59:59", amount: 12500 },
      { day, time: "23:59:59", amount: 35000 },
    ],
  },
  web: [{ day, number: "ORD-12", items: [{ product, qty: 2 }] }],
};
test("Daily totals include early sales, zero days and returns", () => {
  const days = series(report, "Both");
  assert.equal(days.length, 10);
  assert.deepEqual(
    days.map((d) => d.Website),
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 47500],
  );
  const last = days.at(-1);
  assert.equal(last.Showroom, 20000);
  assert.equal(last.hours.length, 15);
  assert.equal(last.hours[0].Showroom, 30000);
  assert.equal(last.hours[0].Website, 0);
  assert.equal(last.hours.at(-1).Showroom, -10000);
  assert.equal(last.hours.at(-1).Website, 35000);
  assert.equal(last.hours.at(-1).rows.length, 2);
  assert.equal(series(report, "Website").at(-1).Showroom, 0);
  assert.equal(series(report, "Showroom").at(-1).Website, 0);
});
test("Best sellers combine net showroom units with deliveries by date and product", () => {
  assert.equal(leaders(report, "Both")[0].qty, 4);
  assert.equal(leaders(report, "Showroom", day)[0].qty, 2);
  assert.equal(leaders(report, "Website")[0].rows[0].tab, "orders");
  assert.deepEqual(leaders(report, "Both", "2026-12-26"), []);
});

import { matchesSupply, highlights } from "../studio/metrics.mjs";
test("Least selling includes zero sales only on eligible channels", () => {
  const d = {
    lines: [
      { product: "B", qty: 2 },
      { product: "B", qty: -1 },
    ],
    web: [],
    stock: [
      { product: "B", name: "Suit" },
      { product: "A", name: "Sari", online: false },
    ],
  };
  assert.deepEqual(
    leaders(d, "Showroom", null, true).map((g) => g.qty),
    [0, 1],
  );
  assert.deepEqual(
    leaders(d, "Website", null, true).map((g) => g.id),
    ["B"],
  );
  assert.deepEqual(
    leaders(d, "Both").map((g) => g.qty),
    [1],
  );
});
test("Mixed orders retain their linked later request without restoring the item", () => {
  const row = {
    web: {
      orderId: "ORD",
      items: [{ fulfilment: "make" }, { fulfilment: "stock" }],
    },
    later: true,
  };
  for (const choice of ["make", "stock", "later"])
    assert.ok(matchesSupply(row, choice));
  assert.equal(
    matchesSupply(
      { web: { items: [{ available: false }], consultationPlan: ["stock"] } },
      "stock",
    ),
    false,
  );
});
test("24-hour count excludes the boundary and cancelled sales do not add revenue", () => {
  const now = 1e9;
  const stats = Object.fromEntries(
    highlights(
      "enquiries",
      [
        [null, now - 86400000, null, "sale", 10000],
        [null, now, null, "cancelled", 5000],
        [null, now - 1, null, "processed", null],
      ],
      now,
    ),
  );
  assert.equal(stats["New · 24 hours"], 2);
  assert.equal(stats.Processed, 2);
  assert.equal(stats.Cancelled, 1);
  assert.equal(stats.Pending, 0);
  assert.equal(stats["Sales · 1"], undefined);
});
