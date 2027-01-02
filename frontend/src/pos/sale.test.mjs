import { test } from "node:test";
import assert from "node:assert/strict";
import { emptySale, catalogue, bill, paise } from "./sale.mjs";
const p = {
  title: "Noor",
  price: "2000.50",
  status: "published",
  balances: [
    { id: "one", sku: "KC-US-0001", quantity: 3, reserved: 1, colour: "Blue" },
  ],
};
const rows = catalogue([p]);
function sample() {
  return { ...emptySale(), lines: [{ ...rows[0], qty: 2, discount: "1" }] };
}
test("showroom filters exclude demos, drafts, archived and online-only; retain metre stock", () => {
  const products = [
    { isDemo: true },
    { status: "draft" },
    { status: "archived" },
    { salesChannels: { showroom: false } },
  ];
  assert.equal(catalogue(products.map((v) => ({ ...p, ...v }))).length, 0);
  assert.equal(rows[0].available, 2);
  const fabric = catalogue([{ ...p, sellingUnit: "metre" }]);
  assert.equal(fabric[0].sellingUnit, "metre");
  assert.equal(fabric[0].available, 2);
});
test("sale rejects reserved stock, missing lines and price changes", () => {
  const s = sample();
  assert.throws(() => bill(s, [{ ...rows[0], available: 1 }]), /1 available/);
  assert.throws(() => bill(s, []), /changed/);
  assert.throws(() => bill(s, [{ ...rows[0], price: 2100 }]), /changed/);
});
test("split advance, charges and discounts calculate in paise", () => {
  const s = {
    ...sample(),
    stitching: "500",
    extra: "100",
    discount: "200",
    tax: "5",
    payments: { Cash: "1000", Card: "2000", UPI: "300" },
  };
  const d = bill(s, rows);
  assert.equal(d.tax, 22000);
  assert.equal(d.total, 462000);
  assert.equal(d.due, 132000);
});
test("reject invalid amounts, excess discounts, overpayment", () => {
  for (const n of ["-1", "1.234", "1e3"]) assert.throws(() => paise(n));
  assert.throws(
    () => bill({ ...sample(), discount: "5000" }, rows),
    /discount/,
  );
  assert.throws(
    () => bill({ ...sample(), payments: { Cash: "5000" } }, rows),
    /Payment/,
  );
});
