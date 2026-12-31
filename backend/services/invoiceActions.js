import { validAmount,precision,extended } from "../services/units.js";
import { createHash, randomUUID } from "node:crypto";
import {readBusiness} from "./businessSettings.js";
import { SaleError } from "./pos.js";

function check(ok, message) {
  if (!ok) throw new SaleError(message);
}
const units = (n) => (n / 100).toFixed(2);
const digest = (v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const methods = ["Cash", "UPI", "Card"];
const sum = (a, k) => a.reduce((n, v) => n + v[k], 0);
const amount = (v) => {
  check(
    typeof v === "string" && /^\d{1,10}(\.\d{1,2})?$/.test(v),
    "Enter an amount with up to two decimal places.",
  );
  return Math.round(Number(v) * 100);
};
// Differences between cumulative rounded allocations preserve every paise,
// including when items from one line are returned in several visits.
export function share(total, part, whole) {
  if (!whole) return 0;
  if (!Number.isInteger(part) || !Number.isInteger(whole)) {
    part = Math.round(part * 100);
    whole = Math.round(whole * 100);
  }
  return Number(
    (2n * BigInt(total) * BigInt(part) + BigInt(whole)) / (2n * BigInt(whole)),
  );
}
export function creditLines(d) {
  const original = d.originalTotal ?? d.total;
  const weight = sum(d.lines, "net") + d.stitching + d.extra;
  let offset = 0;
  const items = d.lines.map((line, index) => {
    const credit =
      share(original, offset + line.net, weight) -
      share(original, offset, weight);
    offset += line.net;
    return {
      sku: line.sku,
      name: line.name,
      qty: line.qty,
      ...(line.sellingUnit==="metre"?{sellingUnit:"metre"}:{}),
      credit,
      key: "item:" + index,
      used: 0,
    };
  });
  for (const event of d.activity || []) {
    if (event.type === "payment") continue;
    const source = items.find((v) => v.key === event.line);
    check(source, "Invoice history needs review.");
    source.used = precision(source.used + event.qty);
    if (event.replacement)
      items.push({ ...event.replacement, key: event.key, used: 0 });
  }
  return items;
}

async function payment(db, id, event, refund = false) {
  const value = refund ? event.refund : event.amount;
  if(event.type==="payment"){
    const {values}=await readBusiness(db);
    check(!values.methods || values.methods.includes(event.method),"This payment method is disabled. Refresh and select another.");
  }
  check(methods.includes(event.method), "Choose the payment method.");
  await db.query(
    `INSERT INTO "Payment"(id,"saleId",method,status,"amountInr",reference,"verifiedBy","verifiedAt")
 VALUES ($1,$2,$3,$4,$5,$6,$7,now())`,
    [
      event.key,
      id,
      event.method.toLowerCase(),
      refund ? "refunded" : "verified",
      units(value),
      event.reference || null,
      event.admin,
    ],
  );
}

async function prepareReturn(db, d, input, event, lookup) {
  const item = creditLines(d).find((i) => i.key === input.line);
  const qty = input.qty;
  check(
    item && validAmount(qty,item.sellingUnit) && qty > 0 && qty <= precision(item.qty - item.used),
    "Choose an eligible item and return quantity.",
  );
  check(
    typeof input.restock === "boolean" &&
      typeof input.reason === "string" &&
      input.reason.trim() &&
      input.reason.length <= 160,
    "Choose the condition and give a return reason.",
  );
  Object.assign(event, {
    sku: item.sku,
    line: item.key,
    qty,
    reason: input.reason.trim(),
    restock: input.restock,
    credit:
      share(item.credit, item.used + qty, item.qty) -
      share(item.credit, item.used, item.qty),
  });
  const exchange = event.type === "exchange";
  const skus = [item.sku];
  if (exchange) {
    check(
      typeof input.sku === "string" && input.sku && input.sku !== item.sku,
      "Choose a different replacement SKU.",
    );
    skus.push(input.sku);
  }
  const { rows } = await db.query(
    `SELECT i.id, i.quantity-i.reserved AS available, v.sku,v.size,v.colour,r."sourceId",r."sellingUnit",
 coalesce(v."sellingPriceInr",r."sellingPriceInr") price,coalesce(v."costPriceInr",r."costPriceInr") cost
 FROM "Inventory" i JOIN "ProductVariant" v ON v.id=i."variantId" AND v."productId"=i."productId"
 JOIN "ProductReference" r ON r.id=i."productId" WHERE r."sourceType"='products' AND v.sku=ANY($1::text[])
 ORDER BY i.id FOR UPDATE OF i FOR SHARE OF v,r`,
    [skus],
  );
  check(rows.length === skus.length, "SKU unavailable. Check Inventory.");
  if (exchange) {
    const row = rows.find((r) => r.sku === input.sku);
    const [p] = await lookup.products([row.sourceId]);
    check(
      p &&
        !p.isDemo &&
        (!p.status || p.status === "published") &&
        p.salesChannels?.showroom !== false &&
        (row.sellingUnit==="metre") === (item.sellingUnit==="metre") &&
        Number(row.cost) > 0 &&
        Number(row.price) > 0 &&
        Number(row.price) === Number(p.price),
      "Replacement unavailable. Refresh inventory and check pricing.",
    );
    check(Number(row.available) >= qty, "Not enough replacement stock.");
    const unit = amount(row.price),
      base = extended(unit,qty);
    check(
      Number.isSafeInteger(base) && base <= 999999999999,
      "Replacement amount too large.",
    );
    event.replacement = {
      ...(row.sellingUnit==="metre"?{sellingUnit:"metre"}:{}),
      sku: row.sku,
      name: p.title,
      option: [row.size, row.colour].filter(Boolean).join(" / "),
      qty,
      unit,
      credit: base + share(base, d.rate, 10000),
    };
  }
  event.total = d.total - event.credit + (event.replacement?.credit || 0);
  check(
    event.total >= 0 && event.total <= 999999999999,
    "Check the adjusted total.",
  );
  event.refund = Math.max(0, d.paid - event.total);
  event.due = Math.max(0, event.total - d.paid);
  return rows;
}

async function recordReturn(db, d, event, rows) {
  const e = event;
  await db.query(
    `INSERT INTO "Return"(id,"saleId",reason,"refundInr",restock,"adminId") VALUES($1,$2,$3,$4,$5,$6)`,
    [e.key, d.id, e.reason, units(e.refund), e.restock, e.admin],
  );
  async function movement(sku, delta) {
    const row = rows.find((v) => v.sku === sku);
    const result = await db.query(
      'UPDATE "Inventory" SET quantity=quantity+$1,"updatedAt"=now() WHERE id=$2 AND quantity+$1>=reserved',
      [delta, row.id],
    );
    check(result.rowCount === 1, "Stock changed. Review the invoice again.");
    await db.query(
      `INSERT INTO "StockMovement"(id,"inventoryId",type,quantity,reason,"referenceId","adminId")
    VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        randomUUID(),
        row.id,
        delta > 0 ? "return" : "sale",
        delta,
        d.number + " · " + e.type,
        d.id,
        e.admin,
      ],
    );
  }
  if (e.restock) await movement(e.sku, e.qty);
  if (e.replacement) {
    const replacement = rows.find((row) => row.sku === e.replacement.sku);
    e.costSnapshotPaise = amount(replacement.cost);
    e.replacement.productId = replacement.sourceId;
    await movement(e.replacement.sku, -e.qty);
  }
  if (e.refund) await payment(db, d.id, e, true);
  d.originalTotal ??= d.total;
  d.total = e.total;
  d.refunded = (d.refunded || 0) + e.refund;
  d.paid -= e.refund;
  d.due = e.due;
  d.activity.push(e);
  const remains = creditLines(d).some((item) => item.used < item.qty);
  await db.query('UPDATE "Sale" SET status=$1,"updatedAt"=now() WHERE id=$2', [
    remains ? "partially_returned" : "returned",
    d.id,
  ]);
}

export async function invoiceAction(
  pool,
  id,
  input,
  admin,
  lookup,
  preview = false,
) {
  check(
    input &&
      typeof input.key === "string" &&
      /^[a-f0-9-]{36}$/i.test(input.key) &&
      admin &&
      ["payment", "return", "exchange"].includes(input.type),
    "Invalid invoice action.",
  );
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const {
      rows: [sale],
    } = await db.query(
      `SELECT s.status,i.snapshot FROM "Sale" s JOIN "Invoice" i ON i."saleId"=s.id WHERE s.id=$1 FOR UPDATE OF s,i`,
      [id],
    );
    const d = sale?.snapshot;
    check(
      d && d.id === id && sale.status !== "cancelled",
      "This invoice is unavailable or cancelled.",
    );
    d.activity ??= [];
    const hash = digest({ admin, input });
    const previous = d.activity.find((a) => a.key === input.key);
    if (previous) {
      check(
        previous.hash === hash && !preview,
        "This action was already recorded. Refresh the invoice.",
      );
      await db.query("COMMIT");
      return d;
    }
    check(
      input.version === d.activity.length,
      "Invoice changed. Reload it before recording another transaction.",
    );
    const {
      rows: [record],
    } = await db.query(
      `SELECT coalesce(sum(CASE WHEN status='verified' THEN "amountInr" WHEN status='refunded' THEN -"amountInr" ELSE 0 END),0) AS net FROM "Payment" WHERE "saleId"=$1`,
      [id],
    );
    check(
      Math.round(Number(record.net) * 100) === d.paid &&
        d.total - d.paid === d.due,
      "Payment history does not match. Review before continuing.",
    );
    const event = {
      key: input.key,
      type: input.type,
      admin,
      hash,
      date: new Date().toISOString(),
      method: input.method,
    };
    check(
      typeof input.reference === "string" && input.reference.length <= 80,
      "Check payment reference.",
    );
    event.reference = input.reference.trim();
    if (input.type === "payment") {
      check(!preview, "Invalid preview.");
      event.amount = amount(input.amount);
      check(
        event.amount > 0 && event.amount <= d.due,
        "Enter a positive payment no greater than the outstanding balance.",
      );
      await payment(db, id, event);
      d.payments[event.method] = (d.payments[event.method] || 0) + event.amount;
      d.paid += event.amount;
      d.due -= event.amount;
      event.due = d.due;
      d.activity.push(event);
    } else {
      const rows = await prepareReturn(db, d, input, event, lookup);
      const quote = {
        credit: event.credit,
        total: event.total,
        due: event.due,
        refund: event.refund,
        replacement: event.replacement || null,
      };
      if (preview) {
        await db.query("ROLLBACK");
        return { ...quote, token: digest(quote) };
      }
      check(
        input.token === digest(quote),
        "Terms changed. Review the return again.",
      );
      if (!event.refund) {
        delete event.method;
        event.reference = "";
      }
      await recordReturn(db, d, event, rows);
    }
    await db.query(
      'UPDATE "Invoice" SET snapshot=$1,"updatedAt"=now() WHERE "saleId"=$2',
      [d, id],
    );
    await db.query("COMMIT");
    return d;
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
