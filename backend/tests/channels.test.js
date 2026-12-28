import test from "node:test";
import assert from "node:assert/strict";
import { clock, period, websiteSummary } from "../services/businessReport.js";
import { websiteCost } from "../services/websiteOrders.js";
import { remainder } from "../services/submittedBag.js";
test("Website payment windows, balances and frozen order costs", () => {
  const day = "2026-12-27",
    at = "2026-12-26T19:07:04Z";
  assert.equal(clock(at), "00:37:04");
  const items = [{ productId: "A", sku: "V", quantity: 2 }];
  assert.equal(websiteCost(items, []), null);
  const cost = websiteCost(items, [{ sourceId: "A", sku: "V", cost: "12.50" }]);
  assert.equal(cost, 2500);
  const order = {
    createdAt: at,
    totalINR: 60,
    paidPaise: 2000,
    merchandiseCostPaise: cost,
    payments: [{ at, amount: 2000 }],
    status: "Ordered",
  };
  const report = websiteSummary(
    [
      order,
      { ...order, status: "Cancelled" },
      { ...order, status: "Pending" },
      { ...order, createdAt: "2026-12-01" },
    ],
    { start: day, end: day, today: day },
  );
  assert.equal(report.sales.length, 1);
  assert.equal(report.sales[0].profit, 3500);
  assert.equal(report.todayPaid, 4000);
  assert.equal(report.balances.length, 2);
  assert.equal(report.balances[0].due, 4000);
});
test("Checkout removes the submitted colour and size only", () => {
  const a = { productId: "A", size: "L", quantity: 1, colour: "Red" };
  const b = { ...a, colour: "Blue" };
  assert.deepEqual(remainder([a, b], [a]), [b]);
  assert.deepEqual(remainder([a, b], [a, b]), []);
  assert.deepEqual(remainder([a, b], [{ ...a, size: "S" }]), [a, b]);
});

test("Ten days include today in India across a year boundary", () => {
  const now = new Date("2026-12-31T18:31:00Z");
  assert.deepEqual(period({ preset: "ten" }, now), {
    start: "2026-12-23",
    end: "2027-01-01",
    today: "2027-01-01",
  });
});
