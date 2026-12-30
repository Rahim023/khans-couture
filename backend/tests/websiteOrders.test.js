import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  checkout,
  orderChange,
  priceLines,
  manageWebsite,
} from "../services/websiteOrders.js";
import Product from "../models/Products.js";
import Order from "../models/orders.js";
import Cart from "../models/Cart.js";
import Sequence from "../models/Sequence.js";
const product = {
  _id: "kc-test",
  title: "Noor",
  price: 6500,
  stock: 2,
  sku: "N",
  sizes: ["M"],
  colours: ["Wine"],
};
const line = {
  productId: "kc-test",
  title: "Fake",
  price: 6500,
  quantity: 1,
  size: "M",
  colour: "Wine",
};
const price = (lines, p = product) => priceLines(lines, new Map([[p._id, p]]));
test("catalogue pricing and combined stock use server values", () => {
  const quoted = price([line]);
  assert.equal(quoted.totalINR, 6500);
  assert.equal(quoted.items[0].title, "Noor");
  assert.throws(() => price([line, { ...line, quantity: 2 }]), /stock/);
  for (const change of [
    { size: "S" },
    { colour: "Ivory" },
    { price: 1 },
    { quantity: -1 },
  ])
    assert.throws(() => price([{ ...line, ...change }]));
  for (const change of [
    { isDemo: true },
    { status: "archived" },
    { salesChannels: { online: false } },
  ])
    assert.throws(() => price([line], { ...product, ...change }));
  const tracked = {
    ...product,
    inventoryMode: "postgres",
    variants: [{ size: "M", colour: "Wine", stock: 1, sku: "variant" }],
  };
  assert.equal(price([line], tracked).items[0].sku, "variant");
  assert.throws(() => price([line, line], tracked), /stock/);
});
test("payment and delivery use paise, reject unconfirmed money and overpayment", () => {
  const o = { status: "Processing", totalINR: 100.1, paidPaise: 10000 };
  const b = { status: "Delivered", method: "Cash", received: true };
  assert.throws(() => orderChange(o, b, "staff"), /balance/);
  assert.throws(
    () => orderChange(o, { ...b, payment: "0.11" }, "staff"),
    /exceeds/,
  );
  assert.throws(
    () => orderChange(o, { ...b, payment: "0.10", received: false }, "staff"),
    /Confirm/,
  );
  const changes = orderChange(o, { ...b, payment: "0.10" }, "staff");
  assert.equal(changes.$push.payments.amount, 10);
  assert.equal(changes.$set.paidPaise, 10010);
  assert.equal(changes.$inc.revision, 1);
  assert.throws(
    () => orderChange({ ...o, status: "Pending" }, b, "staff"),
    /stage/,
  );
  assert.throws(
    () => orderChange(o, { status: "Cancelled" }, "staff"),
    /payment/,
  );
});
test("checkout retries reuse the reference and confirmation checks stock and revision", async (t) => {
  const old = process.env.KC_INVENTORY_MODE;
  process.env.KC_INVENTORY_MODE = "mongo";
  t.after(() => {
    if (old === undefined) delete process.env.KC_INVENTORY_MODE;
    else process.env.KC_INVENTORY_MODE = old;
  });
  let saved,
    stock = 2;
  t.mock.method(Sequence, "findByIdAndUpdate", async () => ({ value: 10 }));
  t.mock.method(Product, "find", () => ({
    lean: async () => [{ ...product, stock }],
  }));
  t.mock.method(Order, "findOne", () => ({ lean: async () => saved }));
  t.mock.method(Order, "create", async (data) => {
    const doc = new Order(data);
    await doc.validate();
    saved = doc.toObject();
    return saved;
  });
  const req = {
    user: {
      id: "a".repeat(24),
      _id: "a".repeat(24),
      username: "Test",
      phone: "1234567890",
      email: "test@example.test",
    },
    body: { key: randomUUID(), items: [line], totalINR: 1, consume:true },
  };
  const res = {
    status(n) {
      this.code = n;
      return this;
    },
    json(o) {
      return o;
    },
  };
  let bag={items:[{...line, quantity:2},{...line,size:"L"}],consumed:[]};
  t.mock.method(Cart,"findOne",()=>({lean:async()=>bag}));
  t.mock.method(Cart,"updateOne",async(q,op)=>{
    assert.equal(String(q.user),req.user.id);
    bag={items:op.$set.items,consumed:op.$push.consumed.$each};
    return {matchedCount:1};
  });
  const first = await checkout(req, res);
  assert.equal(first.bagSynced,true);
  assert.equal(bag.items.length,2);
  assert.equal(bag.items[0].quantity,1);
  assert.equal(bag.items[1].size,"L");
  assert.equal(first.status, "Pending");
  assert.equal(first.totalINR, 6500);
  assert.deepEqual(await checkout(req, res), first);
  assert.equal(bag.items[0].quantity,1);
  await checkout({ ...req, body: { ...req.body, note: "different" } }, res);
  assert.equal(res.code, 409);
  t.mock.method(Order, "findById", () => ({ lean: async () => saved }));
  t.mock.method(Order, "findOneAndUpdate", async (q, u) => {
    assert.equal(q.revision, 0);
    saved = { ...saved, ...u.$set, revision: 1 };
    return saved;
  });
  const confirm = {
    params: { id: saved._id },
    body: { status: "Ordered", revision: 0 },
    user: req.user,
  };
  assert.match(first.reference, /^ENQ-/);
  assert.equal(saved.orderId, undefined);
  await manageWebsite(confirm, res);
  assert.equal(res.code, 409);
  assert.equal(saved.orderId, undefined);
  Object.assign(confirm.body, { payment: "100", method: "Cash", received: true });
  stock = 0;
  await manageWebsite(confirm, res);
  assert.equal(saved.status, "Pending");
  stock = 2;
  await manageWebsite(confirm, res);
  assert.equal(saved.status, "Ordered");
  assert.match(saved.orderId, /^ORD-/);
  assert.equal(saved.invoice.paid,10000);
  assert.equal(saved.invoice.due,640000);
  res.code = 200;
  await manageWebsite(confirm, res);
  assert.equal(res.code, 409);
});
