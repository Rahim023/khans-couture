import test from "node:test";
import assert from "node:assert/strict";
import { rankPieces } from "../services/bestsellers.js";
import { reviewPhoto } from "../services/reviewPhoto.js";

test("Best sellers combine delivered pieces and net showroom units", () => {
  const date = "2026-11-12T10:00:00Z";
  const snapshot = {
    date,
    lines: [{ name: "Suit", sku: "A", qty: 3, net: 3000 }],
    stitching: 0,
    extra: 0,
    billDiscount: 0,
    activity: [{ type: "return", line: "item:0", qty: 2, date }],
  };
  const variants = [{ sku: "A", sourceId: "suit" }];
  assert.deepEqual(
    rankPieces([{ _id: "kurti", units: 2 }], [{ snapshot }], variants),
    ["kurti", "suit"],
  );
  assert.deepEqual(
    rankPieces(
      [
        { _id: "kurti", units: 2 },
        { _id: "suit", units: 2 },
      ],
      [{ snapshot }],
      variants,
    ),
    ["suit", "kurti"],
  );
});
test("Reject oversized and malformed photos", () => {
  for (const s of [
    "data:image/jpeg;base64,AAAA",
    "data:image/jpeg;base64," + "A".repeat(95000),
    "https://example.com",
    {},
  ])
    assert.equal(reviewPhoto(s), null);
});
