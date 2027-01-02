export const STOCK_BATCH_LIMIT = 250;
export const movementLabels = {
  purchase: "Add stock",
  sale: "Record stock sale",
  return: "Return stock",
  damage: "Record damage",
  correction: "Correct stock count",
};
export const canSellStock = p => p.status !== "draft" && p.status !== "archived" && p.salesChannels?.showroom !== false;
const rounded = value => Math.round(value * 100) / 100;
const units = (value, metre) => Number.isFinite(value) && value >= 0 && value <= 999999999 &&
  (metre ? /^\d+(\.\d{1,2})?$/.test(String(value)) : Number.isSafeInteger(value));

export function buildStockPreview(targets, type, reason, common, overrides = {}) {
  if (!Object.hasOwn(movementLabels, type)) throw Error("Choose a movement.");
  if (!targets.length || targets.length > STOCK_BATCH_LIMIT) throw Error("Select up to " + STOCK_BATCH_LIMIT + " stock lines.");
  if (!reason.trim() || reason.trim().length > 180) throw Error("Enter a reason or receipt number (up to 180 characters).");
  const seen = new Set();
  return targets.map(({p,b}) => {
    const prefix = (b.sku || p.title) + ": ";
    if (!b.id || seen.has(b.id) || p.isDemo || p.status === "archived") throw Error(prefix + "Stock line unavailable.");
    seen.add(b.id);
    if (type === "sale" && !canSellStock(p)) throw Error(prefix + "Showroom sales are disabled.");
    const metre = p.sellingUnit === "metre";
    const raw = String(overrides[b.id] ?? common).trim();
    const quantity = Number(raw);
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || !units(quantity, metre) || (type !== "correction" && quantity === 0))
      throw Error(prefix + (metre ? "Enter a valid length in metres (up to two decimals)." : "Enter a valid whole-piece quantity."));
    const expected = Number(b.quantity), reserved = Number(b.reserved);
    if (!units(expected, metre) || !units(reserved, metre) || reserved > expected) throw Error(prefix + "Reload stock balances.");
    const next = type === "correction" ? quantity : rounded(expected + (["damage","sale"].includes(type) ? -quantity : quantity));
    if (!units(next, metre) || next < reserved) throw Error(prefix + "Not enough unreserved stock or quantity too large.");
    if (next === expected) throw Error(prefix + "Quantity is unchanged.");
    return { productId: String(p._id), id: String(b.id), sku: b.sku, title: p.title, quantity, expected, reserved, next, unit: metre ? "m" : "pcs" };
  });
}

export function stockBatchPayload(preview, type, reason, newId) {
  return {type, reason: reason.trim(), items: preview.map(({productId,id,quantity,expected}) =>
    ({productId, id, quantity, expected, requestId: newId()}))};
}
