import mongoose from "mongoose";
import Order from "../models/orders.js";
import User from "../models/User.js";
import {
  isCustomer,
  phoneKey,
  resolveContact,
  addCustomer,
} from "./studioCustomers.js";
import { requireValue, validKey } from "./atelier.js";

const Note =
  mongoose.models.StudioNote ||
  mongoose.model(
    "StudioNote",
    new mongoose.Schema(
      {
        _id: String,
        customer: { type: String, index: true },
        note: String,
        actor: String,
        createdAt: { type: Date, default: Date.now },
      },
      { versionKey: false },
    ),
  );

// Separate reads by stable account key. No phone-based joins or customer creation on read.
async function person(db, key) {
  const missing = "Customer unavailable. Refresh the directory.";
  if (key.startsWith("pos:")) {
    const {
      rows: [c],
    } = await db.query('SELECT id,"mongoUserId" FROM "Customer" WHERE id=$1 AND "customerId"<>\'KC-WLK\'', [
      key.slice(4),
    ]);
    requireValue(c, missing);
    if (c.mongoUserId)
      requireValue(!(await User.exists({ _id: c.mongoUserId })), missing);
    return { key, id: c.id };
  }
  requireValue(/^[a-f0-9]{24}$/.test(key), missing);
  const account = await User.findById(key)
    .select("email emailVerified role")
    .lean();
  requireValue(account && isCustomer(account), missing);
  const {
    rows: [pg],
  } = await db.query('SELECT id FROM "Customer" WHERE "mongoUserId"=$1', [key]);
  return { key, id: pg?.id, source: "Website" };
}

export async function leads(db) {
  return (
    await db.query(`SELECT id,reference,contact AS name,phone,kind,source,version,
 details->>'Garment' AS garment,to_char("followUp",'YYYY-MM-DD') AS "followUp",consent
 FROM "Enquiry" WHERE "customerId" IS NULL AND work->>'stage' NOT IN ('cancelled','delivered') ORDER BY "createdAt" DESC`)
  ).rows;
}

export async function linkLead(db, id, b, user) {
  requireValue(
    b?.confirmed === true &&
      typeof b.customerKey === "string" &&
      b.customerKey.length <= 100,
    "Verify the identity with the customer first.",
  );
  const {
    rows: [lead],
  } = await db.query('SELECT * FROM "Enquiry" WHERE id=$1 FOR UPDATE', [id]);
  requireValue(
    lead &&
      !lead.customerId &&
      lead.version === b.version &&
      !["cancelled", "delivered"].includes(lead.work.stage),
    "This enquiry has changed. Refresh before linking.",
  );
  const customer =
    b.customerKey === "new"
      ? await addCustomer(db, lead.contact, lead.phone)
      : await resolveContact(db, b.customerKey);
  requireValue(
    customer && phoneKey(customer.phone) === phoneKey(lead.phone),
    "Select a customer with the same number.",
  );
  const entry = {
    stage: lead.work.stage,
    actor: String(user._id),
    at: new Date().toISOString(),
    note: "Identity checked · linked " + customer.customerId,
  };
  await db.query(
    `UPDATE "Enquiry" SET "customerId"=$1,version=version+1,work=jsonb_set(work,'{history}',(work->'history')||$2::jsonb),"updatedAt"=now() AT TIME ZONE 'UTC' WHERE id=$3`,
    [customer.id, JSON.stringify([entry]), id],
  );
  return { reference: lead.reference + " · " + customer.customerId };
}

export async function profile(db, key) {
  const c = await person(db, key);
  const [sales, jobs, online, notes] = await Promise.all([
    db.query(
      `SELECT s.id,s."invoiceNumber",s.status,s."createdAt" AT TIME ZONE 'UTC' AS "createdAt",
 (SELECT json_agg(json_build_object('id',p.id,'method',p.method,'status',p.status,
 'amount',round(p."amountInr"*100),'at',coalesce(p."verifiedAt",p."createdAt") AT TIME ZONE 'UTC') ORDER BY p."createdAt")
 FROM "Payment" p WHERE p."saleId"=s.id AND p.status IN ('verified','refunded')) AS payments,
 CASE WHEN s.status='cancelled' THEN 0 ELSE (i.snapshot->>'paid')::bigint END AS paid,
 CASE WHEN s.status='cancelled' THEN 0 ELSE (i.snapshot->>'due')::bigint END AS due
 FROM "Sale" s LEFT JOIN "Invoice" i ON i."saleId"=s.id WHERE s."customerId"=$1 ORDER BY s."createdAt" DESC`,
      [c.id || null],
    ),
    db.query(
      `SELECT id,reference,work->>'orderId' AS "orderId",kind,details->>'Garment' AS garment,work->>'stage' AS stage,
 work->>'measurements' AS measurements,work->'quote' AS quote,work->'accepted' AS accepted,
 (SELECT json_agg(json_build_object('amount',p->'amount','method',p->>'method','at',p->>'at')) FROM jsonb_array_elements(work->'payments') p) AS payments,
 (SELECT COALESCE(sum((p->>'amount')::bigint),0) FROM jsonb_array_elements(work->'payments') p) AS paid,
 "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
 FROM "Enquiry" WHERE "customerId"=$1 ORDER BY "createdAt" DESC`,
      [c.id || null],
    ),
    c.source === "Website"
      ? Order.find({ user: c.key })
          .select("orderId enquiryId invoiceNumber paymentRecorded consulting totalINR paidPaise payments.amount payments.at payments.method status createdAt -_id")
          .sort({ createdAt: -1 })
          .lean()
      : [],
    Note.find({ customer: c.id && c.source === "Website" ? { $in: [key, "pos:" + c.id] } : key })
      .select("note actor createdAt")
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  return { sales: sales.rows, jobs: jobs.rows, online, notes };
}

export async function appendNote(db, key, b, user) {
  const c = await person(db, key);
  const id = validKey(b?.key),
    actor = String(user._id);
  requireValue(
    typeof b.note === "string" && b.note.trim() && b.note.length <= 600,
    "Enter a note of 1 to 600 characters.",
  );
  const doc = { customer: c.key, note: b.note.trim(), actor };
  try {
    await Note.create({ _id: id, ...doc });
  } catch (e) {
    if (e.code !== 11000) throw e;
    requireValue(
      await Note.exists({ _id: id, ...doc }),
      "This note changed. Reopen the profile.",
    );
  }
  return Note.findById(id).select("note actor createdAt").lean();
}
