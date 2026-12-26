import mongoose from "mongoose";
import { database, mode, StockError } from "./inventory.js";
export const defaults = {
  fabric:
    "Cotton|Silk|Organza|Georgette|Chiffon|Velvet|Chinon|Crepe|Rayon|Net|Satin|Muslin|Linen|Viscose".split(
      "|",
    ),
  category: [
    "Suit",
    "Lehenga",
    "Anarkali",
    "Sharara Set",
    "Co-ord Set",
    "Kurti",
    "Gown",
  ],
  embroidery: [
    "Hand Embroidery",
    "Machine Embroidery",
    "Computer Embroidery",
    "Combination",
  ],
  technique: ["Dabka", "Zardozi", "Aari", "Sequin", "Thread Work"],
  size: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "Free Size", "Custom"],
  colour: [
    "Wine",
    "Maroon",
    "Navy Blue",
    "Royal Blue",
    "Bottle Green",
    "Ivory",
    "Dusty Pink",
    "Black",
    "Grey",
    "Blue",
    "Red",
    "Green",
    "Gold",
    "Pink",
    "White",
  ],
  prefixes: {
    bridals: "BR",
    "ready-to-wear": "RTW",
    "luxury-pret": "LP",
    unstitched: "US",
  },
  thresholds: {
    bridals: 0,
    "ready-to-wear": 2,
    "luxury-pret": 1,
    unstitched: 0,
    kurti: 3,
  },
};
const Config = mongoose.model(
  "CatalogueSetting",
  new mongoose.Schema(
    { _id: String, values: mongoose.Schema.Types.Mixed },
    { timestamps: true },
  ),
);
export function clean(kind, value) {
  if (value == null) return "";
  if (
    typeof value !== "string" ||
    value.trim().length > ({ size: 40, colour: 60 }[kind] || 100)
  )
    throw new StockError("Invalid " + kind);
  const s = value.trim().replace(/\s+/g, " ");
  if (kind === "size") {
    const sizes = {
      SMALL: "S",
      MEDIUM: "M",
      LARGE: "L",
      "EXTRA SMALL": "XS",
      "EXTRA LARGE": "XL",
      "2XL": "XXL",
      XXXL: "3XL",
      XXXXL: "4XL",
      FREE: "Free Size",
      "FREE SIZE": "Free Size",
      CUSTOM: "Custom",
    };
    return Object.hasOwn(sizes, s.toUpperCase())
      ? sizes[s.toUpperCase()]
      : s.toUpperCase();
  }
  const valueCase = s
    .toLowerCase()
    .replace(/(^|[\s/-])([a-z])/g, (v) => v.toUpperCase());
  return kind === "colour" ? valueCase.replace(/\bGray\b/g, "Grey") : valueCase;
}
export async function settings() {
  const doc = await Config.findById("catalogue").lean();
  return { ...defaults, ...doc?.values };
}
export async function configure(req, res) {
  try {
    if (req.method === "GET") return res.json(await settings());
    const { kind, value, remove } = req.body;
    if (!Object.hasOwn(defaults, kind)) throw new StockError("Unknown setting");
    const path = "values." + kind;
    if (Array.isArray(defaults[kind])) {
      const v = clean(kind, value);
      if (!v) throw new StockError("Enter an option");
      await Config.updateOne(
        { _id: "catalogue", [path]: { $exists: false } },
        { $set: { [path]: defaults[kind] } },
      );
      await Config.updateOne(
        { _id: "catalogue" },
        { $setOnInsert: { values: defaults } },
        { upsert: true },
      );
      await Config.updateOne(
        { _id: "catalogue" },
        remove ? { $pull: { [path]: v } } : { $addToSet: { [path]: v } },
      );
    } else {
      const keys = Object.keys(defaults[kind]);
      if (
        !keys.every((k) =>
          kind === "prefixes"
            ? typeof value?.[k] === "string" && /^[A-Z0-9]{2,6}$/.test(value[k])
            : Number.isInteger(value?.[k]) &&
              value[k] >= 0 &&
              value[k] <= 99999,
        )
      )
        throw new StockError("Check all prefixes or stock limits.");
      if (
        kind === "prefixes" &&
        new Set(keys.map((k) => value[k])).size !== keys.length
      )
        throw new StockError("Each collection needs a unique prefix.");
      await Config.updateOne(
        { _id: "catalogue" },
        {
          $set: { [path]: Object.fromEntries(keys.map((k) => [k, value[k]])) },
        },
        { upsert: true },
      );
    }
    res.json(await settings());
  } catch (e) {
    res
      .status(e.status || 400)
      .json({
        message: e.status ? e.message : "Could not save product settings.",
      });
  }
}
export function attributes(body) {
  const enabled = body.hasEmbroidery ?? !!body.embroidery;
  if (typeof enabled !== "boolean")
    throw new StockError("Choose Yes or No for embroidery.");
  const salesChannels = {
    online: body.online ?? true,
    showroom: body.showroom ?? true,
  };
  if (
    Object.values(salesChannels).some((v) => typeof v !== "boolean") ||
    (!salesChannels.online && !salesChannels.showroom)
  )
    throw new StockError("Select a sales channel.");
  const threshold =
    body.threshold === "" || body.threshold == null
      ? null
      : Number(body.threshold);
  if (
    threshold !== null &&
    (!Number.isInteger(threshold) || threshold < 0 || threshold > 99999)
  )
    throw new StockError("Invalid low stock threshold.");
  return {
    category: clean("category", body.category) || "Garment",
    salesChannels,
    lowStockThreshold: threshold,
    fabric: {
      top: clean("fabric", body.fabric),
      bottom: clean("fabric", body.bottom),
      dupatta: clean("fabric", body.dupatta),
    },
    embroidery: {
      enabled,
      type: enabled ? clean("embroidery", body.embroidery) : "",
      techniques: enabled
        ? (body.techniques || [])
            .map((x) => clean("technique", x))
            .filter(Boolean)
        : [],
    },
  };
}
// Financial values belong exclusively to the protected admin response.
export async function enrich(products) {
  if (mode() === "mongo") return products;
  const { rows } = await database().query(
    `SELECT r."sourceId",r."costPriceInr"::float8 AS cost,v.sku,v.size,v.colour,i.id,i.quantity::float8 AS quantity,i.reserved::float8 AS reserved
 FROM "ProductReference" r LEFT JOIN "ProductVariant" v ON v."productId"=r.id
 LEFT JOIN "Inventory" i ON i."variantId"=v.id AND i."productId"=r.id
 WHERE r."sourceType"='products' AND r."sourceId"=ANY($1::text[]) ORDER BY v.sku`,
    [products.map((p) => String(p._id))],
  );
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.sourceId)) groups.set(row.sourceId, []);
    groups.get(row.sourceId).push(row);
  }
  return products.map((p) => {
    const balances = groups.get(String(p._id)) || [];
    return {
      ...p,
      cost: balances[0]?.cost ?? null,
      balances: balances.filter((b) => b.id),
    };
  });
}
export async function syncReference(product, updates, cost) {
  if (mode() === "mongo") return;
  if (cost != null && !/^\d{1,10}(\.\d{1,2})?$/.test(String(cost)))
    throw new StockError("Enter a valid cost.");
  if (cost != null && Number(cost) <= 0)
    throw new StockError("Enter a positive cost price.");
  const result = await database().query(
    `UPDATE "ProductReference" SET title=$1,"sellingPriceInr"=$2,"costPriceInr"=COALESCE($3,"costPriceInr"),"updatedAt"=NOW() WHERE "sourceType"='products' AND "sourceId"=$4`,
    [
      updates.title ?? product.title,
      updates.price ?? product.price,
      cost ?? null,
      product._id,
    ],
  );
  if (!result.rowCount && cost != null)
    throw new StockError(
      "Create an opening SKU in Inventory before setting cost.",
    );
}
