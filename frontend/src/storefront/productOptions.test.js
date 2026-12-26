import test from "node:test";
import assert from "node:assert/strict";
import { getProductOptions } from "./productOptions.js";

test("tracked product options use stock for the selected colour and size", () => {
  const product = {
    inventoryMode: "postgres",
    variants: [
      { colour: "Wine", size: "S", stock: 2, sku: "wine-s" },
      { colour: "Wine", size: "M", stock: 3 },
      { colour: "Ivory", size: "S", stock: 4 },
    ],
  };
  assert.deepEqual(getProductOptions(product).colours, ["Wine", "Ivory"]);
  assert.equal(getProductOptions(product, "Wine").stock, 5);
  const selected = getProductOptions(product, "Wine", "S");
  assert.equal(selected.stock, 2);
  assert.equal(selected.variant.sku, "wine-s");
  assert.equal(selected.sizeRequired, true);
  assert.equal(getProductOptions(product, "Ivory", "M").stock, 0);
});

test("legacy unstitched size is optional but signature sizes are required", () => {
  const product = { section: "unstitched", sizes: ["S", "M"], stock: 3 };
  assert.equal(getProductOptions(product).sizeRequired, false);
  assert.equal(getProductOptions(product, "", "", true).sizeRequired, true);
  assert.equal(getProductOptions(product).stock, 3);
});

test("missing tracked variants do not crash or invent stock", () => {
  const result = getProductOptions({ inventoryMode: "postgres" });
  assert.deepEqual(result.sizes, []);
  assert.equal(result.stock, 0);
});
