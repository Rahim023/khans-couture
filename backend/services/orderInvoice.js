import { readBusiness } from "./businessSettings.js";
import { database, mode } from "./inventory.js";
import { invoicePdf } from "./posPdf.js";
import Order from "../models/orders.js";

// This snapshot belongs to the order. Never create a second POS sale.
export async function issueInvoice(reference, customer, items, total, payment, db) {
  if (!payment?.amount || payment.amount <= 0 || payment.amount > total || !reference)
    throw Error("Invalid invoice payment");
  const { name, address, phone, email, terms } = mode() === "postgres"
    ? (await readBusiness(db || database())).values : {};
  const lines = items.map(i => ({
    name: i.title, sku: i.sku, option: [i.size, i.colour].filter(Boolean).join(" / "),
    qty: i.quantity, unit: Math.round(i.price * 100), net: Math.round(i.price * 100) * i.quantity,
  }));
  if (lines.reduce((sum, line) => sum + line.net, 0) !== total)
    throw Error("Invoice total mismatch");
  return {
    number: "KC-INV-" + reference, date: payment.at,
    shop: { name, address, phone, email, terms },
    buyer: { name: customer.name, phone: customer.phone, customerId: customer.customerId },
    lines, total, gross: total, billDiscount: 0, discount: 0,
    paid: payment.amount, due: total - payment.amount, payments: { [payment.method]: payment.amount },
  };
}

export async function downloadOrderInvoice(req, res) {
  res.set("Cache-Control", "private, no-store");
  try {
    const orderId = req.params.orderId;
    const id = String(req.user._id);
    const admin = req.user.role === "admin" || (req.user.emailVerified !== false &&
      !!req.user.email && (process.env.ADMIN_EMAILS || "").toLowerCase().split(",")
        .some(s => s.trim() === req.user.email.toLowerCase()));
    let record = await Order.findOne({ orderId, ...(admin ? {} : { user: id }) })
      .select("+invoice payments.amount payments.method").lean();
    if (!record && mode() === "postgres") {
      const result = await database().query(
        `SELECT e.work->'invoice' AS invoice, e.work->'payments' AS payments
         FROM "Enquiry" e LEFT JOIN "Customer" c ON c.id=e."customerId"
         WHERE e.work->>'orderId'=$1 AND ($2::boolean OR c."mongoUserId"=$3 OR e.work->>'storefrontAdminId'=$3)`,
        [orderId, admin, id]);
      record = result.rows[0];
    }
    if (!record?.invoice) return res.sendStatus(404);
    const d = record.invoice;
    const payments = {};
    for (const p of record.payments) payments[p.method] = (payments[p.method] || 0) + p.amount;
    const paid = Object.values(payments).reduce((sum, n) => sum + n, 0);
    const doc = invoicePdf({ ...d, payments, paid, due: d.total - paid, notes: "Order " + orderId });
    res.type("application/pdf").attachment(d.number + ".pdf");
    doc.on("error", () => res.destroy());
    doc.pipe(res);
    doc.end();
  } catch {
    if (!res.headersSent) res.sendStatus(503);
    else res.destroy();
  }
}
