import { validAmount,extended } from "../services/units.js";
import { createHash, randomUUID as uuid } from "node:crypto";

import { walkIn, WALK_ID, phoneKey } from "./customerIdentity.js";
import {readBusiness} from "./businessSettings.js";
export class SaleError extends Error {}
function check(condition, message) {
  if (!condition) throw new SaleError(message);
}
function text(value, max = 120) {
  check(
    typeof value === "string" && value.length <= max,
    "Check the sale fields and notes length.",
  );
  return value.trim();
}
function money(v) {
  if (v === "") return 0;
  check(
    ["string", "number"].includes(typeof v) &&
      /^\d{1,9}(\.\d{1,2})?$/.test(String(v)),
    "Invalid INR amount.",
  );
  return Math.round(Number(v) * 100);
}
const rupees = (n) => (n / 100).toFixed(2);

const lock = (db, key) =>
  db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [key]);

async function customer(db, s, lookup) {
  const key = text(s.customer);
  if (key === "walk") return walkIn(db);
  let row;
  if (key.startsWith("pos:")) {
    row = (
      await db.query(
        'SELECT * FROM "Customer" WHERE id=$1 AND "mongoUserId" IS NULL',
        [key.slice(4)],
      )
    ).rows[0];
  } else if (key === "new") {
    row=await lookup.addCustomer(db,text(s.name),text(s.phone,30),s.email);
  } else {
    check(/^[0-9a-f]{24}$/i.test(key), "Choose a customer.");
    const user = await lookup.user(key);
    check(user && user.role !== "admin", "Customer unavailable.");
    row = (
      await db.query(
        `INSERT INTO "Customer"(id,"mongoUserId","customerId",name,email,phone,"updatedAt")
    VALUES($1,$2,$3,$4,$5,$6,now()) ON CONFLICT ("mongoUserId") DO NOTHING RETURNING *`,
        [uuid(), key, user.customerId || "WEB-" + key, user.username, user.email, "+" + phoneKey(user.phone,user.country)],
      )
    ).rows[0];
    if(!row){
      const saved=(await db.query('SELECT id,"customerId" FROM "Customer" WHERE "mongoUserId"=$1',[key])).rows[0];
      if(saved)row={...saved,name:user.username,phone:"+"+phoneKey(user.phone,user.country)};
    }
  }
  check(row && row.customerId !== WALK_ID, "Customer unavailable.");
  return { id: row.id, customerId: row.customerId, name: row.name, phone: row.phone || "",
    source: key === "new" || key.startsWith("pos:") ? "Showroom" : "Website", type:"Registered" };
}

async function quote(db, s, lookup) {
  check(
    Array.isArray(s.lines) && s.lines.length > 0 && s.lines.length <= 100,
    "Choose 1–100 stock lines.",
  );
  const ids = s.lines.map((l) => text(l?.id));
  check(new Set(ids).size === ids.length, "Combine duplicate stock lines.");
  // Lock in one order, including prices, before checking unreserved quantities.
  const { rows } = await db.query(
    `SELECT i.id,i."productId",i."variantId",i.quantity-i.reserved AS available,
   r."sourceId",r."sellingUnit",v.sku,v.size,v.colour,
   coalesce(v."sellingPriceInr",r."sellingPriceInr") AS price,coalesce(v."costPriceInr",r."costPriceInr") AS cost
   FROM "Inventory" i JOIN "ProductReference" r ON i."productId"=r.id
   JOIN "ProductVariant" v ON v.id=i."variantId" AND v."productId"=r.id
   WHERE i.id=ANY($1::text[]) AND r."sourceType"='products'
   ORDER BY i.id FOR UPDATE OF i FOR SHARE OF r,v`,
    [ids],
  );
  check(rows.length === ids.length, "Stock line missing. Refresh inventory.");
  const products = await lookup(rows.map((r) => r.sourceId));
  let gross = 0,
    lineDiscount = 0;
  const lines = s.lines.map((l) => {
    const row = rows.find((r) => r.id === l.id),
      p = products.find((p) => String(p._id) === row.sourceId);
    const { sku, size, colour } = row;
    const option = [size, colour].filter(Boolean).join(" / ");
    check(
      p &&
        !p.isDemo &&
        (!p.status || p.status === "published") &&
        p.salesChannels?.showroom !== false &&
        (row.sellingUnit === "metre") === (p.sellingUnit === "metre") &&
        l.sku === sku &&
        l.option === option &&
        l.name === p.title,
      sku + " changed or is unavailable. Refresh the draft.",
    );
    check(
      validAmount(l.qty,row.sellingUnit) &&
        l.qty > 0 &&
        l.qty <= Number(row.available),
      sku + " has " + row.available + " available. Check stock.",
    );
    check(Number(row.cost) > 0, sku + " needs a cost price in inventory.");
    const unit = money(row.price),
      discount = money(l.discount);
    check(
      unit > 0 && unit === money(l.price) && unit === money(p.price),
      "Price changed for " + sku + ". Refresh the draft.",
    );
    const amount = extended(unit,l.qty);
    check(
      Number.isSafeInteger(amount) && amount >= discount,
      "Check quantity and discount for " + sku + ".",
    );
    gross += amount;
    lineDiscount += discount;
    return {
      name: p.title,
      sku,
      option,
      qty: l.qty,
      ...(row.sellingUnit==="metre"?{sellingUnit:"metre"}:{}),
      unit,
      discount,
      net: amount - discount,
    };
  });
  const stitching = money(s.stitching),
    extra = money(s.extra),
    billDiscount = money(s.discount),
    rate = money(s.tax);
  const subtotal = gross + stitching + extra,
    discount = lineDiscount + billDiscount,
    base = subtotal - discount;
  check(
    subtotal <= 999999999999 &&
      base >= 0 &&
      rate <= 10000 &&
      Number.isSafeInteger(base * 10000),
    "Check bill amount, discounts and tax.",
  );
  const tax = Math.round((base * rate) / 10000),
    total = base + tax;
  check(
    total > 0 && total <= 999999999999 && total === s.total,
    "The total must be positive and match the reviewed bill.",
  );
  const payments = {},
    methods = ["Cash", "UPI", "Card"];
  check(
    s.payments &&
      typeof s.payments === "object" &&
      !Array.isArray(s.payments) &&
      Object.keys(s.payments).every((k) => methods.includes(k)),
    "Invalid payment method.",
  );
  let paid = 0;
  for (const method of methods) {
    const amount = money(s.payments[method]);
    if (amount) payments[method] = amount;
    paid += amount;
  }
  check(paid <= total, "Payments exceed the bill.");
  return {
    rows,
    receipt: {
      lines,
      stitching,
      extra,
      billDiscount,
      gross,
      subtotal,
      discount,
      rate,
      tax,
      total,
      payments,
      paid,
      due: total - paid,
      notes: text(s.notes, 1000),
    },
  };
}

export async function confirmSale(pool, s, admin, lookup) {
  check(
    s && typeof s.key === "string" && /^[a-f0-9-]{36}$/i.test(s.key) && admin,
    "Invalid sale request.",
  );
  const hash = createHash("sha256").update(JSON.stringify(s)).digest("hex");
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await lock(db, "pos:" + s.key);
    const old = (
      await db.query(
        `SELECT s."cashierId",s."requestHash",i.snapshot FROM "Sale" s JOIN "Invoice" i ON i."saleId"=s.id WHERE s."idempotencyKey"=$1`,
        [s.key],
      )
    ).rows[0];
    if (old) {
      check(
        old.cashierId === admin && old.requestHash === hash,
        "This draft was already confirmed. Check Sales & invoices.",
      );
      await db.query("COMMIT");
      return old.snapshot;
    }
    const { rows, receipt: d } = await quote(db, s, lookup.products);
    const {values: shop} = await readBusiness(db);
    if(shop.methods && Object.keys(d.payments).some(k=>d.payments[k]>0&&!shop.methods.includes(k))) throw new SaleError("Payment method disabled. Review the payment split.");
    check(text(s.customer) !== "walk" || !d.due, "Register the customer before leaving a balance due.");
    const buyer = await customer(db, s, lookup);
    const id = uuid();
    const number =
      "KC-POS-" +
      String(
        (await db.query(`SELECT nextval('"KcPosInvoice"') n`)).rows[0].n,
      ).padStart(6, "0");
    const {
      rows: [sale],
    } = await db.query(
      `INSERT INTO "Sale"(id,"invoiceNumber","idempotencyKey","customerId","subtotalInr","discountInr","taxInr","payableInr","updatedAt","cashierId","requestHash","createdAt")
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,now() AT TIME ZONE 'UTC') RETURNING "createdAt" AT TIME ZONE 'UTC' AS stamp`,
      [
        id,
        number,
        s.key,
        buyer.id,
        rupees(d.subtotal),
        rupees(d.discount),
        rupees(d.tax),
        rupees(d.total),
        admin,
        hash,
      ],
    );
    for (const l of d.lines) {
      const r = rows.find((v) => v.sku === l.sku);
      const updated = await db.query(
        'UPDATE "Inventory" SET quantity=quantity-$1,"updatedAt"=now() WHERE id=$2 AND quantity-reserved >= $1',
        [l.qty, r.id],
      );
      check(updated.rowCount === 1, "Insufficient stock for " + l.sku);
      await db.query(
        `INSERT INTO "SaleItem"(id,"saleId","productId","variantId","titleSnapshot","skuSnapshot",quantity,"costSnapshotInr","priceSnapshotInr","lineTotalInr") VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          uuid(),
          id,
          r.productId,
          r.variantId,
          l.name,
          l.sku,
          l.qty,
          r.cost,
          rupees(l.unit),
          rupees(l.net),
        ],
      );
      await db.query(
        `INSERT INTO "StockMovement"(id,"inventoryId",type,quantity,reason,"referenceId","adminId") VALUES($1,$2,'sale',$3,$4,$5,$6)`,
        [uuid(), r.id, -l.qty, number, id, admin],
      );
    }
    for (const [method, value] of Object.entries(d.payments)) {
      await db.query(
        `INSERT INTO "Payment"(id,"saleId",method,status,"amountInr","verifiedBy","verifiedAt") VALUES($1,$2,$3,'verified',$4,$5,now())`,
        [uuid(), id, method.toLowerCase(), rupees(value), admin],
      );
    }
    const snapshot = {
      ...(shop.name ? {shop:{name:shop.name,address:shop.address,phone:shop.phone,email:shop.email,terms:shop.terms}} : {}),
      ...d,
      buyer,
      id,
      number,
      date: sale.stamp.toISOString(),
    };
    await db.query(
      `INSERT INTO "Invoice"(id,"saleId","invoiceNumber",snapshot,"pdfStatus","updatedAt") VALUES($1,$2,$3,$4,'on_demand',now())`,
      [uuid(), id, number, snapshot],
    );
    await db.query("COMMIT");
    return snapshot;
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
