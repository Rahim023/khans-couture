import { extended,validAmount } from "../services/units.js";
import { database, mode } from "./inventory.js";
import Order from "../models/orders.js";

// Build once per report. Never match different products by title or SKU alone.
export function costLookup(rows) {
  const products = new Map();
  for (const r of rows) {
    if (!products.has(r.sourceId)) products.set(r.sourceId, []);
    products.get(r.sourceId).push(r);
  }
  return (items) => {
    if (!items?.length) return null;
    let total = 0;
    for (const item of items) {
      if (!validAmount(item.quantity,item.sellingUnit) || item.quantity <= 0)
        return null;
      const options = products.get(item.productId) || [];
      const candidates = item.sku
        ? options.filter((r) => r.sku === item.sku)
        : options.filter(
            (r) =>
              (!item.size || r.size === item.size) &&
              (!item.colour || r.colour === item.colour),
          );
      // Old orders without a SKU are usable only when all matching variants agree.
      const costs = new Set(
        candidates.map((r) => Math.round(Number(r.cost) * 100)),
      );
      const [unit] = costs;
      if (costs.size !== 1 || !Number.isSafeInteger(unit) || unit <= 0)
        return null;
      total += extended(unit,item.quantity);
    }
    return Number.isSafeInteger(total) ? total : null;
  };
}

export async function snapshotCost(items) {
  if (mode() !== "postgres") return null;
  const { rows } = await database().query(
    `SELECT r."sourceId",v.sku,v.size,v.colour,coalesce(nullif(v."costPriceInr",0),r."costPriceInr") cost
     FROM "ProductReference" r JOIN "ProductVariant" v ON v."productId"=r.id
     WHERE r."sourceType"='products' AND r."sourceId"=ANY($1::text[])`,
    [items.map((i) => i.productId)],
  );
  return costLookup(rows)(items);
}

// Admin-only. Repair missing costs without changing order status or payments.
export async function recordOrderCost(req, res) {
  const { costPaise, revision } = req.body || {};
  if (
    !/^[0-9a-f]{24}$/i.test(req.params.id) ||
    !Number.isSafeInteger(costPaise) ||
    costPaise < 0 ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    return res.status(400).json({ message: "Check the order and cost." });
  try {
    const result = await Order.updateOne(
      {
        _id: req.params.id,
        merchandiseCostPaise: null,
        status: { $nin: ["Pending", "Cancelled"] },
        ...(revision === 0
          ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
          : { revision }),
      },
      { $set: { merchandiseCostPaise: costPaise }, $inc: { revision: 1 } },
      { runValidators: true },
    );
    if (!result.matchedCount)
      return res
        .status(409)
        .json({ message: "Order or cost changed. Refresh the dashboard." });
    return res.json({ saved: true });
  } catch {
    return res
      .status(503)
      .json({ message: "Could not save cost. Refresh before retrying." });
  }
}
