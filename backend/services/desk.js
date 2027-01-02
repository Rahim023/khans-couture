import Order from "../models/orders.js";
import User from "../models/User.js";
import { isCustomer } from "./customerCount.js";
import { availability } from "./websiteOrders.js";

export { invoiceRegister } from "./invoiceLedger.js";

// Compact update tokens for the six registers, with separate summaries in paise.
export async function activity(db) {
  const [web, jobs, pos, people, accounts] = await Promise.all([
    Order.find()
      .select(
        "orderId enquiryId invoiceNumber status createdAt updatedAt confirmedAt paymentRecorded consulting totalINR items.productId items.size items.colour items.sku items.quantity",
      )
      .lean()
      .then(availability),
    db.query(
      `SELECT id,source,version,"createdAt" AT TIME ZONE 'UTC' AS "createdAt",work->>'stage' AS stage,work->'invoice'->>'total' AS total,work->'invoice'->>'date' AS issued FROM "Enquiry"`,
    ),
    db.query(
      `SELECT s.id,s.status,i.snapshot->>'total' AS total,s."createdAt" AT TIME ZONE 'UTC' AS "createdAt",s."updatedAt",i."updatedAt" AS issued FROM "Sale" s LEFT JOIN "Invoice" i ON i."saleId"=s.id`,
    ),
    db.query(
      `SELECT id,"mongoUserId","createdAt" AT TIME ZONE 'UTC' AS "createdAt","updatedAt" FROM "Customer" WHERE "customerId"<>'KC-WLK'`,
    ),
    User.find().select("createdAt updatedAt role email emailVerified").lean(),
  ]);
  const data = {
    enquiries: [],
    orders: [],
    custom: [],
    users: [],
    sales: [],
    invoices: [],
  };
  const add = (key, id, created, version) =>
    data[key].push([id, +new Date(created), String(version)]);
  const summary = {
    enquiries: [],
    orders: [],
    custom: [],
    sales: [],
    invoices: [],
  };
  function tally(tab, at, stage, total) {
    summary[tab].push([
      null,
      +new Date(at),
      null,
      stage,
      total == null ? null : Number(total),
    ]);
  }
  for (const o of web) {
    const sold = !!(o.orderId && o.invoiceNumber);
    const cancelled = o.status === "Cancelled";
    const amount = sold ? Math.round(o.totalINR * 100) : null;
    if (o.enquiryId || o.status==="Pending" || !o.orderId)
      tally("enquiries",o.createdAt,cancelled?"cancelled":sold&&o.status!=="Pending"?"processed":"pending",null);
    if (sold) {
      const status = cancelled
        ? "cancelled"
        : o.status === "Delivered"
          ? "delivered"
          : "processed";
      for (const tab of ["orders", "invoices"])
        tally(tab, o.confirmedAt || o.createdAt, status, amount);
    }
    const pending = o.status === "Pending" || !o.orderId;
    const version =
      +o.updatedAt +
      "." +
      (o.items || []).map((i) => (i.available ? 1 : 0)).join("");
    if (pending || o.enquiryId) add("enquiries", "w" + o._id, o.createdAt, version);
    if (o.invoiceNumber) add("orders", "w" + o._id, o.confirmedAt || o.createdAt, version);
    if (o.invoiceNumber)
      add("invoices", "w" + o._id, o.confirmedAt || o.createdAt, version);
  }
  for (const j of jobs.rows) {
    const status =
      j.stage === "cancelled"
        ? "cancelled"
        : j.stage === "delivered"
          ? "delivered"
          : j.stage === "new_enquiry"
            ? "pending"
            : "processed";
    tally("enquiries", j.createdAt, j.issued && status !== "cancelled" ? "processed" : status === "cancelled" ? "cancelled" : "pending", null);
    if (j.issued) {
      tally("orders", j.issued, status, j.total);
      if (j.source === "showroom") tally("sales", j.issued, status, j.total);
      tally("invoices", j.issued, status, j.total);
    }
    add("enquiries", "t" + j.id, j.createdAt, j.version);
    if (j.issued) {
      add("orders", "t" + j.id, j.issued, j.version);
      if(j.source === "showroom") add("sales", "t" + j.id, j.issued, j.version);
      add("invoices", "t" + j.id, j.issued, j.version);
    }
  }
  for (const p of pos.rows) {
    if (p.issued)
      for (const tab of ["sales", "invoices"])
        tally(tab, p.createdAt, p.status, p.total);
    const v = Math.max(+p.updatedAt, +p.issued);
    if (p.issued) add("sales", "p" + p.id, p.createdAt, v);
    if (p.issued) add("invoices", "p" + p.id, p.createdAt, v);
  }
  const linked = new Map(people.rows.map((c) => [c.mongoUserId, c]));
  const known = new Set(accounts.map((u) => String(u._id)));
  for (const u of accounts.filter(isCustomer))
    add(
      "users",
      "u" + u._id,
      u.createdAt,
      Math.max(+u.updatedAt || 0, +linked.get(String(u._id))?.updatedAt || 0),
    );
  for (const c of people.rows)
    if (!known.has(c.mongoUserId))
      add("users", "c" + c.id, c.createdAt, +c.updatedAt);
  return { ...data, summary };
}
