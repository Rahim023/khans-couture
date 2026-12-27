import test from "node:test";
import assert from "node:assert/strict";
import Product from "../models/Products.js";
import { restoreProduct } from "../services/productArchive.js";

test("restore only changes the status of an archived, non-demo product", async (t) => {
  const item = { _id: "KC-042", stock: 4, status: "archived", price: 6000 };
  t.mock.method(Product, "findOneAndUpdate", async (filter, update) => {
    assert.deepEqual(filter, { _id: item._id, status: "archived", isDemo: { $ne: true } });
    assert.deepEqual(update, { $set: { status: "draft" } });
    if (item.status !== filter.status || item.isDemo) return null;
    return Object.assign(item, update.$set);
  });
  const req = { params: { id: item._id }, body: { status: "published", price: 1 } };
  const res = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; },
  };
  await restoreProduct(req, res);
  assert.equal(res.body.success, true);
  assert.deepEqual(item, { _id: "KC-042", stock: 4, price: 6000, status: "draft" });
  item.status = "published";
  await restoreProduct(req, res);
  assert.equal(res.code, 409);
  assert.equal(item.status, "published");
  item.status = "archived";
  item.isDemo = true;
  res.code = 200;
  await restoreProduct(req, res);
  assert.equal(res.code, 409);
  assert.equal(item.status, "archived");
});
