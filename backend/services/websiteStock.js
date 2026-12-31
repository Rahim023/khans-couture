import { precision } from "../services/units.js";
import { randomUUID } from "node:crypto";
import { nextOrderId } from "./idService.js";
import Order from "../models/orders.js";
import { database, mode, StockError } from "./inventory.js";

// Store the requested change first. Its presence fences competing edits until
// the PostgreSQL ledger commits and Mongo can publish the new status/payment.
export async function changeWithStock(filter, change, action, actor, lines) {
  if (mode() !== "postgres")
    throw new StockError(
      "Restore live inventory before cancelling this order.",
      409,
    );
  const id = randomUUID();
  const claimed = await Order.updateOne(
    { ...filter, stockTask: { $exists: false } },
    { $set: { stockTask: { id, change, action, actor, lines } } },
  );
  if (!claimed.modifiedCount) return null;
  return finishStockChange(filter._id, id);
}

async function quantities(client, order, task) {
  const result = new Map();
  if (task.action === "return") {
    const { rows } = await client.query(
      `SELECT "inventoryId", -quantity AS units FROM "StockMovement" WHERE "referenceId"=$1 AND type='sale'`,
      ["web:" + order._id],
    );
    if (!rows.length) throw Error("Website stock ledger missing");
    for (const r of rows) result.set(r.inventoryId, Number(r.units));
  } else {
    const { rows } = await client.query(
      `SELECT i.id,r."sourceId",v.sku,v.size,v.colour FROM "Inventory" i
 JOIN "ProductReference" r ON r.id=i."productId"
 JOIN "ProductVariant" v ON v.id=i."variantId" AND v."productId"=r.id
 WHERE r."sourceType"='products' AND r."sourceId"=ANY($1::text[])`,
      [task.lines.map((l) => l.productId)],
    );
    for (const line of task.lines) {
      const row = rows.find(
        (r) =>
          r.sourceId === line.productId &&
          r.sku === line.sku &&
          (r.size || "") === line.size &&
          (r.colour || "") === line.colour,
      );
      if (!row)
        throw new StockError(
          "Check the selected SKU in Inventory before confirming.",
          409,
        );
      result.set(row.id, precision((result.get(row.id) || 0) + line.quantity));
    }
  }
  return [...result].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

async function finishStockChange(orderId, id) {
  const client = await database().connect();
  const filter = { _id: orderId, "stockTask.id": id };
  let task;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "web:" + orderId,
    ]);
    const order = await Order.findOne(filter).select("+stockTask").lean();
    if (!order) {
      await client.query("ROLLBACK");
      return null;
    }
    task = order.stockTask;
    const prefix = "web:" + task.action + ":" + orderId + ":";
    // All lines commit together, so line zero proves completion after a restart.
    const done = await client.query(
      'SELECT 1 FROM "StockMovement" WHERE id=$1',
      [prefix + "0"],
    );
    if (!done.rowCount) {
      const entries = await quantities(client, order, task);
      if (!entries.length) throw Error("Missing website stock lines");
      for (const [index, [inventoryId, units]] of entries.entries()) {
        const delta = task.action === "sale" ? -units : units;
        const updated = await client.query(
          `UPDATE "Inventory" SET quantity=quantity+$2::numeric,"updatedAt"=now()
 WHERE id=$1 AND quantity+$2::numeric>=reserved`,
          [inventoryId, delta],
        );
        if (!updated.rowCount)
          throw new StockError(
            "Stock changed. Refresh inventory before confirming.",
            409,
          );
        await client.query(
          `INSERT INTO "StockMovement"(id,"inventoryId",type,quantity,reason,"referenceId","adminId") VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [
            prefix + index,
            inventoryId,
            task.action,
            delta,
            "Website " + (order.enquiryId || order.orderId),
            "web:" + orderId,
            task.actor,
          ],
        );
      }
    }
    await client.query("COMMIT");
    // The stock ledger is durable. Publish invoice, payment and order together.
    if (task.change.$set?.invoice && !order.orderId)
      task.change.$set.orderId = await nextOrderId();
  } catch (error) {
    // A definite validation failure may be retried with a fresh quote. Keep
    // ambiguous failures for recovery, including a lost commit acknowledgement.
    try {
      if (error instanceof StockError)
        await Order.updateOne(filter, { $unset: { stockTask: 1 } });
    } finally {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    client.release();
  }
  return Order.findOneAndUpdate(
    filter,
    { ...task.change, $unset: { ...task.change.$unset, stockTask: 1 } },
    { new: true, runValidators: true },
  ).select("-checkoutKey -fingerprint -payments.actor");
}

export async function recoverStockChanges() {
  if (mode() !== "postgres") return;
  const pending = await Order.find({ "stockTask.id": { $exists: true } })
    .select("_id +stockTask")
    .limit(50)
    .lean();
  for (const o of pending) {
    try {
      await finishStockChange(o._id, o.stockTask.id);
    } catch (e) {
      console.error("Website inventory sync pending", o._id, e.name);
    }
  }
}
