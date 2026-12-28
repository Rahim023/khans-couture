import { test } from "node:test";
import assert from "node:assert/strict";
import { featuredEdits } from "./edits.mjs";
test("Show only populated edits, use catalog metadata, sales and curated codes", () => {
  const a = { _id: "a", productCode: "KC-1", title: "Chanderi" },
    b = { _id: "b", title: "Hand embroidered" },
    c = { _id: "c", collections: ["bridals"] };
  assert.deepEqual(Object.keys(featuredEdits([a])), ["New arrivals"]);
  const e = featuredEdits([a, b, c], { handPieces: "kc-1" }, ["b", "c"]);
  assert.deepEqual(e["Best sellers"], [b, c]);
  assert.deepEqual(e["Hand embroidered"], [a, b]);
  assert.deepEqual(e["Wedding edit"], [c]);
});
