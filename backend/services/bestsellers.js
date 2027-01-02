import Order from "../models/orders.js";
import Product from "../models/Products.js";
import { database, mode } from "./inventory.js";
import { movements } from "./businessReport.js";

export function rankPieces(web, receipts, variants) {
  const counts = new Map(),
    sku = new Map(variants.map((v) => [v.sku, v.sourceId]));
  function add(id, qty) {
    if (id && Number.isFinite(qty))
      counts.set(String(id), (counts.get(String(id)) || 0) + qty);
  }
  for (const row of web) add(row._id, row.units);
  for (const { snapshot } of receipts) {
    if (!snapshot?.date || !Array.isArray(snapshot.lines)) continue;
    try {
      for (const line of movements(snapshot, {}))
        add(sku.get(line.sku), line.qty);
    } catch {
      continue;
    }
  }
  return [...counts]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}
let last = 0,
  cached,
  pending;
async function load() {
  const since = new Date(Date.now() - 90 * 86400000);
  const web = await Order.aggregate([
    {
      $match: {
        status: "Delivered",
        $or: [
          { deliveredAt: { $gte: since } },
          { deliveredAt: null, createdAt: { $gte: since } },
        ],
      },
    },
    { $unwind: "$items" },
    { $group: { _id: "$items.productId", units: { $sum: "$items.quantity" } } },
  ]).option({ maxTimeMS: 5000 });
  let receipts = [],
    variants = [];
  if (mode() === "postgres") {
    const db = database();
    receipts = (
      await db.query(
        `SELECT i.snapshot - 'buyer' AS snapshot FROM "Sale" s JOIN "Invoice" i ON i."saleId"=s.id WHERE s.status!='cancelled' AND s."createdAt">=($1::timestamptz AT TIME ZONE 'UTC')`,
        [since],
      )
    ).rows;
    variants = (
      await db.query(
        `SELECT v.sku,r."sourceId" FROM "ProductReference" r JOIN "ProductVariant" v ON v."productId"=r.id WHERE r."sourceType"='products'`,
      )
    ).rows;
  }
  const ids = rankPieces(web, receipts, variants);
  const products = await Product.find({
    _id: { $in: ids },
    status: { $nin: ["draft", "archived"] },
    isDemo: { $ne: true },
    "salesChannels.online": { $ne: false },
  })
    .select("_id")
    .maxTimeMS(5000)
    .lean();
  const allowed = new Set(products.map((p) => String(p._id)));
  cached = ids.filter((id) => allowed.has(id)).slice(0, 12);
  last = Date.now();
}
export async function rankedPieces() {
  if (Date.now() - last > 300000)
    await (pending ??= load().finally(() => { pending = null; }));
  return cached || [];
}
export async function bestsellers(req, res) {
  try {
    res.set("Cache-Control", "public, max-age=60").json(await rankedPieces());
  } catch {
    res.sendStatus(503);
  }
}
