import { orderReceipt } from "./orderInvoice.js";
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import { database } from "./inventory.js";
import { invoicePdf } from "./posPdf.js";
import { phoneKey, WALK_ID } from "./customerIdentity.js";
import { SaleError } from "./pos.js";

// A browser may confirm a displayed recipient, but cannot choose the destination.
async function invoiceRecipient(db, id, expected, lookup, recipient) {
  const order = id.startsWith("order:");
  const row = order
    ? await orderReceipt(id.slice(6), "", true, db)
    : (
        await db.query(
          `SELECT s.status, i.snapshot, c."customerId", c."mongoUserId", c.phone
       FROM "Invoice" i JOIN "Sale" s ON s.id=i."saleId"
       JOIN "Customer" c ON c.id=s."customerId" WHERE s.id=$1`,
          [id],
        )
      ).rows[0];
  const sale = row?.snapshot;
  if (
    !sale ||
    sale.cancelled ||
    row.status?.toLowerCase() === "cancelled" ||
    !row.customerId ||
    row.customerId === WALK_ID ||
    (!order && sale.buyer?.type !== "Registered") ||
    sale.buyer.customerId === WALK_ID
  )
    throw new SaleError(
      "Only active invoices for registered customers can be sent.",
    );
  const user = row.mongoUserId ? await lookup.user(row.mongoUserId) : null;
  const phone = row.mongoUserId
    ? phoneKey(user?.phone, user?.country)
    : phoneKey(row.phone);
  if (
    !/^[1-9]\d{9,14}$/.test(phone) ||
    (recipient ? hash(phone) !== recipient : phone !== expected) ||
    phone !== phoneKey(sale.buyer.phone)
  )
    throw new SaleError(
      "The invoice phone and registered phone don’t match. Check the customer record.",
    );
  return { sale, phone };
}

// Store only a fingerprint. The capability travels in a URL fragment and a POST
// body, so neither the storefront nor the API needs it in request logs.
const hash = (token) => createHash("sha256").update(token).digest("hex");
const links = mongoose.model(
  "InvoiceLink",
  new mongoose.Schema({
    _id: String,
    saleId: String,
    recipient: String,
    expiresAt: { type: Date, expires: 0 },
  }),
);
export async function issueLink(db, id, expected, lookup) {
  const { phone, sale } = await invoiceRecipient(db, id, expected, lookup);
  const token = randomBytes(32).toString("base64url");
  await links.create({
    _id: hash(token),
    saleId: id,
    recipient: hash(phone),
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  return { token, phone, number: sale.number };
}

export async function openInvoice(req, res) {
  res.set({
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });
  const unavailable = () =>
    res.status(404).json({
      message:
        "This link has expired or is unavailable. Ask the showroom for a new invoice link.",
    });
  try {
    const token = req.body?.token;
    if (typeof token !== "string" || !/^[\w-]{43}$/.test(token))
      return unavailable();
    const link = await links
      .findOne({ _id: hash(token), expiresAt: { $gt: new Date() } })
      .lean();
    if (!link) return unavailable();
    const { sale } = await invoiceRecipient(
      database(),
      link.saleId,
      null,
      { user: (id) => User.findById(id).select("phone country").lean() },
      link.recipient,
    );
    const doc = invoicePdf(sale);
    res.attachment(sale.number + ".pdf");
    doc.on("error", () => res.destroy());
    doc.pipe(res);
    doc.end();
  } catch (err) {
    if (res.headersSent) return res.destroy();
    if (err instanceof SaleError) return unavailable();
    res
      .status(503)
      .json({ message: "Unable to prepare the invoice. Please try again." });
  }
}
