import test from "node:test";
import assert from "node:assert/strict";
import { parseJsonProduct } from "../services/jsonProductImport.js";

const cloud = "testcloud";
const publicId = "khans_couture/products/drafts/noor";
const url = "https://res.cloudinary.com/" + cloud + "/image/upload/v123/" + publicId + ".webp";
const base = {
  _id: "36ee8f27-188d-4e96-9b8d-7e170e67e2ac",
  title: "Noor Bridal",
  category: "Lehenga",
  description: "Maroon floral embroidery",
  collections: ["bridals"],
  images: [{ url, publicId, alt: "Front view", type: "front", isPrimary: true, displayOrder: { $numberInt: "0" } }],
  sizes: ["M"],
  colours: ["Maroon"],
  price: { $numberInt: "0" },
  stock: { $numberInt: "0" },
  productCode: "KC-BR-27010101",
  sku: "caller-provided-sku",
  status: "published",
  fabric: { top: "Velvet", dupatta: "Net" },
  embroidery: { enabled: true, type: "Hand Embroidery", techniques: ["Dabka"] },
  includedPieces: ["Lehenga", "Dupatta"],
  occasion: ["Wedding"],
  salesChannels: { online: true, showroom: true },
};

test("Mongo Extended JSON becomes a zero-balance draft, retaining product descriptions", () => {
  const { body, sourceId, images, extra } = parseJsonProduct(base, cloud);
  assert.equal(body.price, 0);
  assert.equal(body.cost, null);
  assert.equal(body.status, "draft");
  assert.deepEqual(body.variants, [{ size: "M", colour: "Maroon", quantity: 0 }]);
  assert.equal(sourceId, base._id);
  assert.notEqual(body.id, sourceId);
  assert(!("productCode" in body));
  assert(!("sku" in body));
  assert.equal(images[0].url, url);
  assert.equal(images[0].displayOrder, 0);
  assert.equal(body.fabric, "Velvet");
  assert.equal(body.techniques[0], "Dabka");
  assert.deepEqual(extra.includedPieces, base.includedPieces);
  assert.equal(extra.fulfillmentType, "in-stock");
});

test("Re-import identity stays stable regardless of legacy codes and timestamps", () => {
  const first = parseJsonProduct(base, cloud);
  assert.deepEqual(parseJsonProduct({ ...base, productCode: "different", sku: "different", updatedAt: new Date().toISOString() }, cloud), first);
  const noId = { ...base, _id: undefined };
  assert.equal(parseJsonProduct(noId, cloud).body.id, parseJsonProduct(noId, cloud).body.id);
  assert.notEqual(parseJsonProduct({ ...noId, title: "Other product" }, cloud).body.id, parseJsonProduct(noId, cloud).body.id);
});

test("Reject untrusted Cloudinary URLs and mismatched image identity", () => {
  for (const image of [
    { url: url.replace("res.cloudinary.com", "example.test") },
    { url: url.replace("testcloud", "othercloud") },
    { url: url.replace("https://", "http://") },
    { url: url.replace("https://", "https://name:secret@") },
    { url: url + "?x=1" },
    { url: url.replace("/v123/", "/") },
    { url: url.replace("/products/", "/custom_orders/") },
    { url, publicId: "another-product" },
    { url: url.replace(".webp", ".svg") },
    { url, type: "invalid" },
  ]) assert.throws(() => parseJsonProduct({ ...base, images: [image] }, cloud));
  assert.throws(() => parseJsonProduct({ ...base, images: [base.images[0], base.images[0]] }, cloud));
});

test("Accept plain JSON, legacy primary image and unambiguous zero-stock variants", () => {
  const { body, images } = parseJsonProduct({ ...base, images: [], img: url, price: 0, stock: 0, sizes: ["M", "L"], colours: ["Maroon", "Black"] }, cloud);
  assert.equal(body.variants.length, 4);
  assert(body.variants.every(v => v.quantity === 0));
  assert.equal(images[0].isPrimary, true);
  assert.equal(body.status, "draft");
});

test("Require explicit variant quantities for multiple stocked variants", () => {
  const stocked = { ...base, price: 5000, stock: 3, cost: 3000, sizes: ["M", "L"] };
  assert.throws(() => parseJsonProduct(stocked, cloud));
  const variants = [{ size: "M", colour: "Maroon", quantity: 1 }, { size: "L", colour: "Maroon", quantity: 2 }];
  assert.deepEqual(parseJsonProduct({ ...stocked, variants }, cloud).body.variants, variants);
  assert.throws(() => parseJsonProduct({ ...stocked, variants, stock: 2 }, cloud));
});

test("Reject invalid collection, title, number and input types", () => {
  for (const patch of [
    { collections: [] }, { collections: ["unknown"] },
    { title: "" }, { title: {} }, { price: -1 }, { price: "Infinity" },
    { price: { $numberInt: "0", $numberLong: "0" } },
    { stock: true }, { images: [], img: "" },
    { colours: "maroon" }, { variants: [] },
  ]) assert.throws(() => parseJsonProduct({ ...base, ...patch }, cloud));
});
