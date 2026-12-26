import test from "node:test";
import assert from "node:assert/strict";
import { demoIds, plan, showDemos } from "../services/demoCatalogue.js";
import { migrate } from "../scripts/demoCatalogue.js";

const sample = {
  _id: demoIds[0],
  title: "Hand embroidered kurta",
  img: "/kc/ready.webp",
  price: 2700,
  stock: 4,
  collections: [],
  schemaVersion: 2,
};
test("Preview is limited to the development database with explicit opt-in", () => {
  const env = {
    NODE_ENV: "development",
    KC_INVENTORY_MODE: "setup",
    KC_SHOW_DEMOS: "true",
  };
  assert.equal(showDemos("KhansCouture_dev", env), true);
  assert.equal(showDemos("KhansCouture", env), false);
  for (const options of [
    { NODE_ENV: "production" },
    { KC_INVENTORY_MODE: "postgres" },
    { KC_SHOW_DEMOS: "false" },
  ]) {
    assert.equal(showDemos("KhansCouture_dev", { ...env, ...options }), false);
  }
});
test("Only the exact 69 audited IDs receive unique codes, including previously migrated records", () => {
  const codes = new Set();
  for (const _id of demoIds) {
    const { set } = plan({ ...sample, _id });
    assert.deepEqual(set.collections, ["ready-to-wear"]);
    assert.equal(set.images[0].url, sample.img);
    assert.equal(set.isDemo, true);
    for (const key of ["stock", "price", "_id"])
      assert.equal(Object.hasOwn(set, key), false);
    codes.add(set.productCode);
    assert.equal(plan({ ...sample, _id, ...set }), null);
  }
  assert.equal(codes.size, 69);
  for (const overrides of [
    { _id: "prod-khans-068" },
    { productCode: "REAL" },
    { stock: -1 },
    { status: "archived" },
  ])
    assert.throws(() => plan({ ...sample, ...overrides }));
});
test("Conflicts, synthetic classifications and local image fallback are visible in the plan", () => {
  const conflict = plan({ ...sample, Signature: true, Wedding: true });
  assert.equal(conflict.basis, "multiple clues");
  assert.ok(conflict.set.collections.includes("luxury-pret"));
  const fallback = plan({ ...sample, img: "", title: "Example" });
  assert.equal(fallback.basis, "sample assignment");
  assert.equal(fallback.placeholder, true);
  assert.match(fallback.set.img, /^\/kc\//);
});
test("Refuse a migration outside the development database", async () => {
  await assert.rejects(migrate({ name: "not-dev" }, "--apply"), /development/);
});
