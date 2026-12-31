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

test("Historical estimates use matching stock and never override recorded profit", () => {
  const day = "2026-12-27";
  const product = { productId: "S", quantity: 2, size: "M" };
  const stocks = [
    { sourceId: "S", sku: "small", size: "S", cost: 10 },
    { sourceId: "S", sku: "medium", size: "M", cost: "20.25" },
  ];
  const legacy = {
    items: [product],
    totalINR: 50,
    createdAt: day,
    status: "Delivered",
  };
  const result = websiteSummary(
    [
      legacy,
      { ...legacy, merchandiseCostPaise: 5500 },
      { ...legacy, items: [{ ...product, size: "" }] },
      { ...legacy, items: [{ ...product, sku: "other" }] },
      { ...legacy, items: [product, { productId: "untracked", quantity: 1 }] },
      { ...legacy, merchandiseCostPaise: 0 },
    ],
    { today: day, start: day, end: day },
    stocks,
  );
  assert.deepEqual(
    result.sales.map((o) => o.profit),
    [950, -500, null, null, null, 5000],
  );
  assert.equal(result.sales[0].estimatedCost, 4050);
  assert.equal(result.sales[1].estimatedCost, undefined);
  assert.equal(websiteCost([], stocks), null);
});

test("Only confirmed orders with no existing cost and a matching revision can be repaired", async (t) => {
  const { recordOrderCost } = await import("../services/orderCosts.js");
  const { default: Order } = await import("../models/orders.js");
  const update = t.mock.method(Order, "updateOne", async () => ({
    matchedCount: 0,
  }));
  const res = {
    status(n) {
      this.code = n;
      return this;
    },
    json(body) {
      this.result = body;
    },
  };
  const req = {
    params: { id: "a".repeat(24) },
    body: { costPaise: -20, revision: 2 },
  };
  await recordOrderCost(req, res);
  assert.equal(res.code, 400);
  assert.equal(update.mock.callCount(), 0);
  req.body.costPaise = 10001;
  await recordOrderCost(req, res);
  assert.equal(res.code, 409);
  const [where, change] = update.mock.calls[0].arguments;
  assert.deepEqual(where.status.$nin, ["Pending", "Cancelled"]);
  assert.equal(where.revision, 2);
  assert.equal(where.merchandiseCostPaise, null);
  assert.deepEqual(change, {
    $set: { merchandiseCostPaise: 10001 },
    $inc: { revision: 1 },
  });
  update.mock.mockImplementation(async () => ({ matchedCount: 1 }));
  await recordOrderCost(req, res);
  assert.equal(res.result.saved, true);
});

test("Manufactured and mixed orders estimate from catalogue cost until actual cost is confirmed",()=>{
 const day="2026-12-27";
 const order={status:"Ordered",madeToOrder:true,totalINR:45000,createdAt:day,items:[{productId:"A",quantity:1,sku:"sku"}]};
 const {sales}=websiteSummary([order,{...order,merchandiseCostPaise:3100000},{...order,items:[...order.items,{productId:"B",quantity:1}]}],{start:day,end:day,today:day},[{sourceId:"A",sku:"sku",cost:"30000.00",quantity:0}]);
 assert.deepEqual(sales.map(s=>s.profit),[1500000,1400000,null]);
 assert.equal(sales[0].estimatedCost,3000000);
});
