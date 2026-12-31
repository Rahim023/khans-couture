import assert from "node:assert/strict";
import test from "node:test";
import {
  ist,
  period,
  movements,
  summarize,
} from "../services/businessReport.js";
const now = new Date("2026-12-25T18:30:00Z");
test("India date boundary and bounded filters", () => {
  assert.equal(ist(now), "2026-12-26");
  assert.equal(period({}, now).start, "2026-12-20");
  assert.equal(period({ preset: "month" }, now).start, "2026-12-01");
  for (const start of ["2026-02-31", "2026-12-27", "2024-01-01", ""])
    assert.equal(
      period({ preset: "custom", start, end: "2026-12-26" }, now),
      null,
    );
});
const snapshot = {
  number: "KC-1",
  buyer: { name: "Demo" },
  date: "2026-12-25T12:00Z",
  lines: [{ sku: "A", name: "Silk", qty: 3, net: 30000 }],
  stitching: 10000,
  extra: 0,
  billDiscount: 4000,
  due: 1500,
  total: 37800,
};
test("Discount before tax, return on later date, no guessed exchange cost", () => {
  const activity = [
    {
      type: "exchange",
      date: now,
      line: "item:0",
      qty: 1,
      key: "swap",
      replacement: { name: "Linen", sku: "B", qty: 1, unit: 8800 },
    },
  ];
  const rows = movements({ ...snapshot, activity }, { A: 5000 });
  assert.deepEqual(
    rows.map((l) => l.net),
    [27000, -9000, 8800],
  );
  assert.equal(rows[1].day, "2026-12-26");
  assert.equal(rows[2].cost, null);
});
test("Separate receipts, deposits, returns, orders, stock and balances", () => {
  const d = summarize(period({}, now), {
    stocks: [
      {
        sourceId: "a",
        sku: "A",
        quantity: 4,
        available: 2,
        threshold: 2,
        cost: 50,
      },
      { sourceId: "b", sku: "B", quantity: 99, cost: 999 },
    ],
    sales: [{ snapshot, costs: { A: 5000 } }],
    products: [
      { _id: "a", collections: ["bridals", "unstitched"] },
      { _id: "b", isDemo: true },
    ],
    web: [{ amount: 70000 }],
    payments: [
      { amount: 15000, method: "cash", at: now },
      { amount: -100, method: "cash", at: now },
    ],
    jobs: [
      {
        work: {
          accepted: true,
          stage: "stitching",
          quote: 1000,
          payments: [{ amount: 200, at: now }],
          fitting: "2026-12-26",
        },
        follow: "2026-12-25",
        consent: false,
      },
    ],
  });
  assert.deepEqual(d.totals, {
    sales: 27000,
    paid: 14900,
    todaySales: 0,
    todayPaid: 14900,
    profit: 12000,
    due: 2300,
    value: 20000,
    unknown: 0,
  });
  assert.equal(d.tasks.length, 1);
  assert.equal(d.stock[0].flag, "Low stock");
  assert.equal(d.lines[0].collection, "Bridal");
});

test("Legacy replacement and return cancel only for the same line and reporting period", () => {
  const exchange = {
    key: "swap",
    type: "exchange",
    line: "item:0",
    qty: 1,
    date: "2026-12-26T21:14:51Z",
    replacement: { sku: "B", qty: 1, unit: 400000 },
  };
  const refund = {
    type: "return",
    line: "swap",
    qty: 1,
    date: "2026-12-27T01:49:22Z",
  };
  const day = "2026-12-27";
  function run(activity, start = day, end = day) {
    const invoice = {
      ...snapshot,
      date: exchange.date,
      billDiscount: 0,
      lines: [
        { sku: "A", qty: 1, net: 400000 },
        { sku: "C", qty: 1, net: 10000 },
      ],
      activity,
    };
    return summarize(
      { start, end, today: day },
      {
        sales: [{ snapshot: invoice, costs: { A: 90000, C: 6000 } }],
        stocks: [],
        payments: [],
        jobs: [],
        products: [],
        web: [],
      },
    );
  }
  assert.equal(run([exchange, refund]).totals.profit, 4000);
  const open = run([exchange]);
  assert.equal(open.totals.profit, null);
  assert.match(open.warnings.join(), /KC-1 · B/);
  assert.equal(
    run([{ ...exchange, costSnapshotPaise: 150000 }]).totals.profit,
    254000,
  );
  const next = "2026-12-28";
  const later = [exchange, { ...refund, date: next + "T01:00Z" }];
  assert.equal(run(later).totals.profit, null);
  assert.equal(run(later, next, next).totals.profit, null);
  assert.equal(run(later, day, next).totals.profit, 4000);
  assert.equal(
    run([
      { ...exchange, replacement: { ...exchange.replacement, qty: 2 } },
      refund,
    ]).totals.profit,
    null,
  );
});

test("Bookings, payment dates and customer types stay separate", () => {
  const work = { accepted:true, stage:"stitching", quote:5000, payments:[{amount:400,at:now}] };
  const d = summarize(period({},now), {
    stocks:[],products:[],payments:[],web:[{amount:300}],
    sales:[{snapshot,customerCode:"KC-WLK"},{snapshot,customerCode:"KC-123"}],
    jobs:[
      {kind:"regular", work, booked:now},
      {kind:"bridal", work, booked:"2026-10-01"},
      {kind:"bridal",work:{...work,stage:"cancelled"},booked:now},
      {kind:"bridal",work:{...work,payments:[]},booked:now}
    ]
  });
  assert.deepEqual(d.customers,{walk:1,registered:2});
  assert.equal(d.bookings.regular.length,1);
  assert.equal(d.bookings.bridal.length,1);
  assert.equal(d.deposits.filter(p=>p.service==="regular").length,1);
});

test("Only original POS lines missing costs use a linked estimate",()=>{
 const run=cost=>summarize(period({},now),{stocks:[],sales:[{snapshot,costs:{A:cost},catalogueCosts:{A:5000}}],payments:[],jobs:[],products:[],web:[]});
 assert.equal(run(0).lines[0].estimatedCost,15000);
 assert.equal(run(0).totals.profit,12000);
 assert.equal(run(4000).totals.profit,15000);
 assert.equal(run(4000).lines[0].estimatedCost,undefined);
});
