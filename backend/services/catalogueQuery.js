import { normalizeSection } from "../utils/normalizeProduct.js";

const flags = { western: "Western", indian: "Indian", men: "Men", women: "Women", wedding: "Wedding", signature: "Signature", discover: "Discover" };
const sectionFlags = { wedding: ["Wedding", "weddingSection"], signature: ["Signature", "signatureSection"], discover: ["Discover", "discoverSection"], kurti: ["kurti"] };
const sorts = {
  "price-asc": { price: 1, _id: 1 },
  "price-desc": { price: -1, _id: -1 },
  name: { title: 1, _id: 1 },
  newest: { createdAt: -1, _id: -1 },
  featured: { "merchandising.isFeatured": -1, trending: -1, _id: 1 },
};
function invalid() { return Object.assign(new Error("Invalid catalogue query"), { status: 400 }); }
function scalar(value, max = 100) {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw invalid();
  return value.trim();
}
function integer(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) throw invalid();
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw invalid();
  return n;
}

export function catalogueQuery(query) {
  const filter = {};
  for (const [key, field] of Object.entries(flags)) {
    const value = scalar(query[key], 5);
    if (value && !["true", "false"].includes(value)) throw invalid();
    if (value === "true") filter[field] = true;
  }
  const collection = scalar(query.collection);
  const category = scalar(query.category);
  if (collection) filter.collections = collection;
  if (category) filter.category = category;
  const section = scalar(query.section);
  if (section) {
    const normalized = normalizeSection(section);
    filter.$or = [
      { section: normalized }, { sections: normalized },
      ...(Object.hasOwn(sectionFlags, normalized) ? sectionFlags[normalized] : []).map(key => ({ [key]: true })),
    ];
  }
  const sort = scalar(query.sort, 20) || "newest";
  if (!Object.hasOwn(sorts, sort)) throw invalid();
  const page = integer(query.page, 1, 500);
  const limit = integer(query.limit, 24, 100);
  return { filter, sort: sorts[sort], page, limit };
}

export function searchQuery(query) {
  const q = scalar(query.q, 80).toLowerCase();
  return { q, literal: q.replace(/[.*+?^$${}()|[\]\\]/g, "\\$&") };
}
