import { visibility } from "../services/demoCatalogue.js";
import { featuredEdits } from "../services/featuredEdits.js";
import { rankedPieces } from "../services/bestsellers.js";
import { readBusiness } from "../services/businessSettings.js";
import { withStock, database, mode } from "../services/inventory.js";
import { catalogueCache, detailReads, searchCache, settingsCache } from "../services/publicReadCache.js";
import { catalogueQuery, searchQuery } from "../services/catalogueQuery.js";
import Product from "../models/Products.js";
import { normalizeProduct } from "../utils/normalizeProduct.js";

const visible = () => ({
  $and: [visibility()],
  status: { $nin: ["draft", "archived"] },
  "salesChannels.online": { $ne: false },
});
const productTimeout = 5000;
// Allowlist catalogue fields, including supported legacy fields. Do not expose
// arbitrary imported Mongo fields (e.g. supplier, cost or internal notes).
const publicFields = [
  "_id", "title", "name", "productName", "productCode", "sku", "skuCode", "code", "slug",
  "description", "brand", "category", "collections", "style", "stitchingType",
  "fulfillmentType", "unstitchedType", "sellingUnit", "pricingType", "priceFrom",
  "salesChannels.online", "salesChannels.showroom", "fabric", "embroidery", "embroideryDetails",
  "occasion", "includedPieces", "careInstructions", "care", "sizes", "colours", "colors",
  "images", "customization", "madeToOrder", "merchandising", "status", "isDemo", "seo",
  "img", "image", "price", "stock", "rating", "trending", "section", "sections",
  "Men", "Women", "Wedding", "Signature", "Discover", "Western", "Indian", "kurti",
  "Kurti", "weddingSection", "signatureSection", "discoverSection", "createdAt", "updatedAt",
].join(" ");
function failed(res, err) {
  if (err.status === 400) return res.status(400).json({ message: "Invalid product query." });
  if (err.status === 503 || err.code === 50) {
    return res.set("Retry-After", "2").status(503).json({ message: "Catalogue is busy. Please try again." });
  }
  console.error("Public product read failed", err.name);
  return res.status(500).json({ message: "Server Error" });
}
export const getAllProducts = async (req, res) => {
  try {
    const options = catalogueQuery(req.query);
    const { filter, sort, page, limit } = options;
    const snapshot = await catalogueCache.get(JSON.stringify(options), async () => {
      const match = { ...visible(), ...filter };
      const [products, total] = await Promise.all([
        Product.find(match).select(publicFields).sort(sort).skip((page - 1) * limit).limit(limit).maxTimeMS(productTimeout).lean(),
        Product.countDocuments(match).maxTimeMS(productTimeout),
      ]);
      return {
        products: await withStock(products.map(normalizeProduct)),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      };
    });
    return res.json(snapshot);
  } catch (err) {
    return failed(res, err);
  }
};

// The homepage needs at most four products per edit, not the full catalogue.
// Keep existing curated, sales-ranked, embroidery and wedding selection rules.
export const getHomeProducts = async (_req, res) => {
  try {
    const data = await catalogueCache.get("home", async () => {
      const [rows, settings, ranked] = await Promise.all([
        Product.find(visible()).select(publicFields).sort({ createdAt: -1, _id: -1 })
          .limit(2001).maxTimeMS(productTimeout).lean(),
        (mode() === "mongo" ? Promise.resolve({ values: {} }) :
          settingsCache.get("business", () => readBusiness(database()))).catch(() => ({ values: {} })),
        rankedPieces().catch(() => []),
      ]);
      // Large catalogues retain the existing paginated fallback until a
      // dedicated materialized homepage index is warranted.
      if (rows.length > 2000) return null;
      const products = await withStock(rows.map(normalizeProduct));
      return {
        edits: featuredEdits(products, settings.values, ranked),
        available: products.filter(p => !p.isDemo && Number(p.stock) > 0).length,
      };
    });
    if (!data) return res.status(409).json({ message: "Use paginated catalogue." });
    return res.json(data);
  } catch (err) {
    return failed(res, err);
  }
};

export const getTrendingProducts = async (_req, res) => {
  try {
    const items = await catalogueCache.get("trending", async () => {
      const products = await Product.find({ ...visible(), trending: true })
        .select(publicFields).sort({ createdAt: -1, _id: -1 }).limit(100).maxTimeMS(productTimeout).lean();
      return withStock(products.map(normalizeProduct));
    });
    return res.json(items);
  } catch (err) {
    return failed(res, err);
  }
};

// Return only the fields search suggestions need. Treat input as literal text.
export const searchProducts = async (req, res) => {
  try {
    const { q, literal } = searchQuery(req.query);
    if (!q) return res.json([]);
    const rows = await searchCache.get(q, async () => {
      const regex = new RegExp(literal, "i");
      return Product.find({
        ...visible(),
        $or: ["title", "name", "productName", "category", "section", "productCode", "_id", "sku", "code"].map(field => ({ [field]: regex })),
      }).select("_id title name productName category productCode isDemo")
        .sort({ createdAt: -1, _id: -1 }).limit(8).maxTimeMS(productTimeout).lean();
    });
    return res.json(rows.map(row => ({ ...row, title: row.title || row.name || row.productName || "" })));
  } catch (err) {
    return failed(res, err);
  }
};

// Detail is always fresh: it is also used by the bag/checkout preflight.
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || id.length > 128) return res.status(400).json({ message: "Invalid product ID." });
    const product = await detailReads.get(id, async () => {
      const row = await Product.findOne({ ...visible(), _id: id }).select(publicFields).maxTimeMS(productTimeout).lean();
      return row ? (await withStock([normalizeProduct(row)]))[0] : null;
    });
    if (!product) return res.status(404).json({ message: "Product not found" });
    return res.json(product);
  } catch (err) {
    return failed(res, err);
  }
};
