import Order from "../models/orders.js";
import User from "../models/User.js";
import { isCustomer } from "./customerCount.js";
import { availability } from "./websiteOrders.js";

// Read the existing issued documents. Never create a mirror sale or second payment.
export async function invoiceRegister(db) {
  const [web, jobs, pos] = await Promise.all([
    Order.find({ invoiceNumber: { $exists: true }, orderId: { $exists: true } })
      .select("+invoice invoiceNumber orderId paidPaise status")
      .lean(),
    db.query(`SELECT source,kind,work->'invoice' AS invoice,work->>'orderId' AS "orderId",
      work->'payments' AS payments,work->>'stage' AS status FROM "Enquiry" WHERE work->'invoice' IS NOT NULL`),
    db.query(
      'SELECT i."saleId",i.snapshot AS invoice,s.status FROM "Invoice" i JOIN "Sale" s ON s.id=i."saleId"',
    ),
  ]);
  const rows = [
    ...web.map((o) => ({ ...o, source: "website", kind: "Stock" })),
    ...jobs.rows.map((o) => ({
      ...o,
      kind: o.kind === "bridal" ? "Bridal" : "Custom",
      paidPaise: o.payments.reduce((s, p) => s + p.amount, 0),
    })),
    ...pos.rows.map((o) => ({ ...o, source: "showroom", kind: "POS" })),
  ];
  return rows
    .filter((r) => r.invoice)
    .map(
      ({ invoice: d, orderId, saleId, status, paidPaise, source, kind }) => ({
        orderId,
        saleId,
        status,
        source,
        kind,
        customerId: d.buyer?.customerId,
        number: d.number,
        date: d.date,
        name: d.buyer?.name,
        phone: d.buyer?.phone,
        total: d.total,
        due:
          status === "cancelled"
            ? 0
            : paidPaise == null
              ? d.due
              : d.total - paidPaise,
      }),
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

// Compact update tokens for the six registers, without contact or financial data.
export async function activity(db) {
  const [web, jobs, pos, people, accounts] = await Promise.all([
    Order.find()
      .select(
        "orderId invoiceNumber status createdAt updatedAt confirmedAt paymentRecorded items.productId items.size items.colour items.sku items.quantity",
      )
      .lean()
      .then(availability),
    db.query(
      `SELECT id,source,version,"createdAt",work->'invoice'->>'date' AS issued FROM "Enquiry"`,
    ),
    db.query(
      `SELECT s.id,s."createdAt",s."updatedAt",i."updatedAt" AS issued FROM "Sale" s LEFT JOIN "Invoice" i ON i."saleId"=s.id`,
    ),
    db.query(
      `SELECT id,"mongoUserId","createdAt","updatedAt" FROM "Customer" WHERE "customerId"<>'KC-WLK'`,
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
  for (const o of web) {
    const pending = o.status === "Pending" || !o.orderId;
    const version =
      +o.updatedAt + "." + (o.items || []).map((i) => (i.available ? 1 : 0)).join("");
    if (pending || o.invoiceNumber)
      add(
        pending ? "enquiries" : "orders",
        "w" + o._id,
        o.confirmedAt || o.createdAt,
        version,
      );
    if (o.invoiceNumber)
      add("invoices", "w" + o._id, o.confirmedAt || o.createdAt, version);
  }
  for (const j of jobs.rows) {
    add("custom", "t" + j.id, j.createdAt, j.version);
    if (j.issued) {
      add(
        j.source === "website" ? "orders" : "sales",
        "t" + j.id,
        j.issued,
        j.version,
      );
      add("invoices", "t" + j.id, j.issued, j.version);
    }
  }
  for (const p of pos.rows) {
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
  return data;
}
