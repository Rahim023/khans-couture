import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeProduct,
  normalizeSignature,
  getPrimaryImage,
} from "../utils/normalizeProduct.js";
import {
  assertSafeDatabase,
  buildMigrationPlan,
  getApplyMode,
} from "../scripts/migrateProductsV2.js";

test("normalizes legacy products and preserves IDs, price and stock", () => {
  const legacy = {
    _id: "legacy-123",
    title: "Legacy Kurti",
    category: "Indian",
    img: "https://example.test/legacy.jpg",
    price: 2499,
    stock: 7,
    trending: true,
    kurti: true,
  };
  const normalized = normalizeProduct(legacy);

  assert.equal(normalized._id, "legacy-123");
  assert.equal(normalized.id, "legacy-123");
  assert.equal(normalized.title, "Legacy Kurti");
  assert.equal(normalized.img, "https://example.test/legacy.jpg");
  assert.equal(normalized.price, 2499);
  assert.equal(normalized.stock, 7);
  assert.deepEqual(normalized.collections, ["ready-to-wear"]);
  assert.equal(normalized.merchandising.isFeatured, true);
});

test("new product fields take precedence and multiple collections are retained", () => {
  const product = normalizeProduct({
    _id: "new-1",
    title: "Bridal Edit",
    category: "Luxury",
    img: "legacy.jpg",
    images: [
      { url: "front.jpg", isPrimary: false, displayOrder: 1 },
      { url: "primary.jpg", isPrimary: true, displayOrder: 0 },
    ],
    collections: ["bridals", "luxury-pret"],
    status: "draft",
    merchandising: { isFeatured: false },
    trending: true,
  });

  assert.deepEqual(product.collections, ["bridals", "luxury-pret"]);
  assert.equal(product.status, "draft");
  assert.equal(product.img, "primary.jpg");
  assert.equal(product.merchandising.isFeatured, false);
});

test("distinguishes missing collections from explicitly empty collections", () => {
  assert.deepEqual(normalizeProduct({ _id: "missing", Wedding: true }).collections, ["bridals"]);
  assert.deepEqual(normalizeProduct({ _id: "empty", collections: [] }).collections, []);
});

test("falls back through title and image fields", () => {
  assert.equal(normalizeProduct({ _id: "name", name: "Fallback name", image: "unused.jpg" }).title, "Fallback name");
  assert.equal(getPrimaryImage({ title: "A", img: "fallback.jpg" }), "fallback.jpg");
  assert.equal(getPrimaryImage({ title: "A" }), "");
});

test("normalizes signature products while retaining legacy signature image array", () => {
  const signature = normalizeSignature({
    _id: "sig-id",
    id: 9,
    sku: "KC-SIG-9",
    slug: "signature-slug",
    title: "Signature Piece",
    images: ["one.jpg", "two.jpg"],
    price: 8000,
    stock: 3,
  });
  assert.equal(signature.id, "sig-id");
  assert.equal(signature.slug, "signature-slug");
  assert.deepEqual(signature.images, ["one.jpg", "two.jpg"]);
  assert.equal(signature.img, "one.jpg");
  assert.deepEqual(signature.collections, ["luxury-pret"]);
  assert.equal(signature.productCode, "KC-SIG-9");
});

test("migration plans are idempotent and do not overwrite explicit fields", () => {
  const alreadyMigrated = buildMigrationPlan({
    _id: "done",
    title: "Done",
    category: "Indian",
    price: 100,
    stock: 1,
    schemaVersion: 2,
  });
  assert.deepEqual(alreadyMigrated.update, {});

  const plan = buildMigrationPlan({
    _id: "legacy",
    title: "Legacy",
    category: "Indian",
    img: "legacy.jpg",
    price: 500,
    stock: 2,
    trending: true,
  });
  assert.equal(plan.update.schemaVersion, 2);
  assert.equal(plan.update.images[0].url, "legacy.jpg");
  assert.equal(plan.update.merchandising.isFeatured, true);
});

test("migration apply mode is explicit and database writes are dev-only", () => {
  assert.equal(getApplyMode([]), false);
  assert.equal(getApplyMode(["--dry-run"]), false);
  assert.equal(getApplyMode(["--apply"]), true);
  assert.equal(getApplyMode(["--apply", "--dry-run"]), false);
  assert.throws(() => assertSafeDatabase("KhansCouture"), /Refusing to write/);
  assert.doesNotThrow(() => assertSafeDatabase("KhansCouture_dev"));
});
