import { createHash } from "node:crypto";
import { SUPPORTED_COLLECTIONS, SUPPORTED_IMAGE_TYPES } from "../utils/normalizeProduct.js";

const assert = (ok, message) => { if (!ok) throw Error(message); };
const object = (v) => v && typeof v === "object" && !Array.isArray(v);
const hash = (v) => createHash("sha256").update(v).digest("hex");
const uuid = (v) => [v.slice(0, 8), v.slice(8, 12), v.slice(12, 16), v.slice(16, 20), v.slice(20, 32)].join("-");
const isUuid = (v) => typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);

function text(v, max = 100, label = "text") {
  if (v == null) return "";
  assert(typeof v === "string" && v.length <= max, `Invalid ${label}.`);
  return v.trim();
}

// Accept ordinary JSON numbers and the canonical Extended JSON exported by MongoDB.
function amount(v, fallback, label) {
  if (v == null || v === "") return fallback;
  if (object(v)) {
    const keys = Object.keys(v);
    assert(keys.length === 1 && ["$numberInt", "$numberLong", "$numberDouble", "$numberDecimal"].includes(keys[0]), `Invalid ${label}.`);
    v = v[keys[0]];
  }
  assert((typeof v === "number" || typeof v === "string") && /^\d{1,10}(\.\d{1,2})?$/.test(String(v)), `Invalid ${label}.`);
  const n = Number(v);
  assert(Number.isFinite(n) && n >= 0, `Invalid ${label}.`);
  return n;
}

function strings(v, max, label, count = 100) {
  if (v == null) return [];
  assert(Array.isArray(v) && v.length <= count, `Invalid ${label}.`);
  return [...new Set(v.map(x => text(x, max, label)).filter(Boolean))];
}

function image(v, cloud, title, index) {
  const row = typeof v === "string" ? { url: v } : v;
  assert(object(row), "Invalid image entry.");
  let u;
  try { u = new URL(text(row.url, 2048, "image URL")); } catch { throw Error("Invalid Cloudinary image URL."); }
  assert(u.protocol === "https:" && u.hostname === "res.cloudinary.com" && !u.port && !u.username && !u.password && !u.search && !u.hash, "Use a direct HTTPS Cloudinary delivery URL.");
  const prefix = `/${cloud}/image/upload/`;
  assert(u.pathname.startsWith(prefix), "Image must belong to this store's Cloudinary account.");
  const path = u.pathname.slice(prefix.length);
  const match = /^v\d+\/(khans_couture\/products\/[A-Za-z0-9_./-]+)\.(webp|png|jpe?g|avif)$/i.exec(path);
  assert(match && !match[1].split("/").some(p => !p || p === "." || p === ".."), "Use a versioned image in the Cloudinary products folder.");
  const publicId = match[1];
  assert(!row.publicId || row.publicId === publicId, "Cloudinary public ID does not match its URL.");
  const type = row.type || (index === 0 ? "front" : "other");
  assert(SUPPORTED_IMAGE_TYPES.includes(type), "Invalid product image type.");
  return { url: u.href, publicId, type, alt: text(row.alt, 500, "image alt text") || title, isPrimary: row.isPrimary === true, displayOrder: amount(row.displayOrder, index, "image order") };
}

export function parseJsonProduct(row, cloud) {
  assert(object(row), "Each JSON entry must be a product object.");
  assert(typeof cloud === "string" && /^[A-Za-z0-9_-]+$/.test(cloud), "Cloudinary is not configured.");
  const title = text(row.title, 300, "title");
  assert(title, "Enter a product title.");
  const collections = strings(row.collections, 40, "collections", 4);
  assert(collections.length && collections.every(x => SUPPORTED_COLLECTIONS.includes(x)), "Select a valid collection.");
  const candidates = Array.isArray(row.images) && row.images.length ? row.images : row.img ? [row.img] : [];
  assert(candidates.length && candidates.length <= 40, "Choose 1–40 uploaded Cloudinary images.");
  const images = candidates.map((v, i) => image(v, cloud, title, i));
  assert(new Set(images.map(x => x.publicId)).size === images.length, "Duplicate product image.");
  images.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.displayOrder - b.displayOrder);
  images.forEach((x, i) => { x.isPrimary = i === 0; x.displayOrder = i; });
  const sizes = strings(row.sizes, 40, "sizes"), colours = strings(row.colours, 60, "colours");
  const stock = amount(row.stock, 0, "stock");
  let variants;
  if (row.variants !== undefined) {
    assert(Array.isArray(row.variants) && row.variants.length && row.variants.length <= 100, "Choose 1–100 stock entries.");
    variants = row.variants.map(v => {
      assert(object(v), "Invalid stock entry.");
      return { size: text(v.size, 40, "size"), colour: text(v.colour, 60, "colour"), quantity: amount(v.quantity, 0, "quantity") };
    });
    assert(row.stock == null || Math.round(variants.reduce((n, v) => n + v.quantity, 0) * 100) === Math.round(stock * 100), "Stock does not match the variant quantities.");
  } else {
    const ss = sizes.length ? sizes : [""], cc = colours.length ? colours : [""];
    assert(ss.length * cc.length <= 100, "Too many size/colour combinations.");
    assert(!stock || ss.length * cc.length === 1, "Supply variant quantities for stocked products with multiple options.");
    variants = ss.flatMap(size => cc.map(colour => ({ size, colour, quantity: stock })));
  }
  const sourceId = isUuid(row._id) ? row._id : null;
  // Stable import identity, never reuse the supplied Mongo ID or product code as the new product's identity.
  const identity = sourceId || JSON.stringify([title, collections, [...images.map(x => x.publicId)].sort()]);
  const id = uuid(hash("json-product-import-v1:" + identity));
  const fabric = object(row.fabric) ? row.fabric : { top: row.fabric };
  const embroidery = object(row.embroidery) ? row.embroidery : { type: row.embroidery };
  const body = {
    id, title, category: text(row.category, 100, "category"), collections,
    description: text(row.description, 20000, "description"),
    price: amount(row.price, 0, "price"), cost: amount(row.cost, null, "cost"),
    status: "draft", variants, photos: images.map(x => hash(x.publicId)),
    fabric: text(fabric.top, 100, "fabric"), bottom: text(fabric.bottom, 100, "fabric"), dupatta: text(fabric.dupatta, 100, "fabric"),
    hasEmbroidery: embroidery.enabled ?? !!embroidery.type, embroidery: text(embroidery.type, 100, "embroidery"), techniques: strings(embroidery.techniques, 100, "techniques"),
    online: row.salesChannels?.online ?? true, showroom: row.salesChannels?.showroom ?? true,
    threshold: amount(row.lowStockThreshold, null, "stock threshold"),
    unstitchedType: row.unstitchedType,
  };
  // Only schema-defined descriptive fields are copied. IDs, productCode, price/stock status flags and timestamps are controlled by the server.
  const extra = {
    fulfillmentType: "in-stock", pricingType: "fixed",
    brand: text(row.brand, 100, "brand"), slug: text(row.slug, 300, "slug"),
    style: text(row.style, 100, "style"),
    occasion: strings(row.occasion, 100, "occasion"), includedPieces: strings(row.includedPieces, 100, "included pieces"),
    careInstructions: strings(row.careInstructions, 250, "care instructions"),
    ...(object(row.seo) ? { seo: { metaTitle: text(row.seo.metaTitle, 300, "SEO title"), metaDescription: text(row.seo.metaDescription, 1000, "SEO description") } } : {}),
  };
  return { body, sourceId, images, extra };
}
