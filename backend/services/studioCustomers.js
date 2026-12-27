import { randomUUID } from "node:crypto";
import Order from "../models/orders.js";
import User from "../models/User.js";
import { nextCustomerId } from "./idService.js";
import { SaleError } from "./pos.js";

import { phoneKey, digits, validPhone } from "./customerIdentity.js";
export { phoneKey, digits };
export function contactNumber(value) {
  if (typeof value !== "string" || !validPhone(value))
    throw new SaleError(
      "Enter a valid mobile number including the country code.",
    );
  const key = phoneKey(value);
  return key.length === 10 ? "+" + key : key;
}
export function isCustomer(user) {
  const owners = (process.env.ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    user.role !== "admin" &&
    !(
      user.emailVerified !== false && owners.includes(user.email?.toLowerCase())
    )
  );
}
export async function directory(db) {
  const [accounts, local, orders] = await Promise.all([
    User.find()
      .select("_id username phone country email customerId role emailVerified")
      .lean(),
    db.query(`SELECT c.id,c."customerId",c."mongoUserId",c.name,c.phone,c.email,
 (SELECT a."beforeJson"->>'customerId' FROM "AuditLog" a WHERE a."entityType"='Customer'
   AND a."entityId"=c.id AND a.action='customer.link' ORDER BY a."createdAt" DESC LIMIT 1) AS "previousId",
 (SELECT count(*)::int FROM "Sale" s WHERE s."customerId"=c.id AND s.status NOT IN ('returned','cancelled')) AS sales,
 (SELECT CASE WHEN count(*) FILTER (WHERE i.snapshot->>'due' IS NULL)>0 THEN NULL
   ELSE coalesce(sum((i.snapshot->>'due')::bigint),0) END FROM "Sale" s
   LEFT JOIN "Invoice" i ON i."saleId"=s.id WHERE s."customerId"=c.id AND s.status NOT IN ('returned','cancelled')) AS "posDue",
 (SELECT coalesce(sum(greatest(0,(e.work->>'quote')::bigint -
     (SELECT coalesce(sum((p->>'amount')::bigint),0) FROM jsonb_array_elements(e.work->'payments') p))),0)
   FROM "Enquiry" e WHERE e."customerId"=c.id AND e.work->>'accepted'='true' AND e.work->>'stage'<>'cancelled') AS "jobDue",
 (SELECT count(*)::int FROM "Enquiry" e WHERE e."customerId"=c.id) AS enquiries
 FROM "Customer" c ORDER BY c."createdAt" DESC`),
    Order.aggregate([
      { $match: { status: {$nin:["Pending","Cancelled"]} } },
      { $group: { _id: "$user", count: { $sum: {$cond:[{$eq:["$status","Delivered"]},1,0]} },
        due:{$sum:{$cond:[{$isNumber:"$paidPaise"},{$subtract:[{$round:[{$multiply:["$totalINR",100]},0]},"$paidPaise"]},0]}}
      } },
    ]),
  ]);
  const webDue=new Map(orders.map(o=>[String(o._id),o.due||0]));
  const delivered = new Map(orders.map((o) => [String(o._id), o.count]));
  const balance = (c) =>
    !c ? 0 : c.posDue == null ? null : Number(c.posDue) + Number(c.jobDue);
  const byWeb = new Map(
    local.rows.filter((x) => x.mongoUserId).map((x) => [x.mongoUserId, x]),
  );
  const known = new Set(accounts.map((u) => String(u._id)));
  return [
    ...local.rows
      .filter((c) => !known.has(c.mongoUserId) && c.customerId !== "KC-WLK")
      .map((c) => ({
        ...c,
        phone: c.phone ? "+"+phoneKey(c.phone) : "",
        legacy: !c.mongoUserId && /^POS-/i.test(c.customerId),
        outstanding: balance(c),
        key: "pos:" + c.id,
        source: c.mongoUserId ? "Website" : "Showroom",
      })),
    ...accounts.filter(isCustomer).map((u) => {
      const linked = byWeb.get(String(u._id));
      return {
        key: String(u._id),
        id: linked?.id,
        customerId: u.customerId || linked?.customerId,
        name: u.username,
        phone: u.phone ? "+" + phoneKey(u.phone, u.country) : "",
        outstanding: balance(linked)==null?null:balance(linked)+(webDue.get(String(u._id))||0),
        delivered: delivered.get(String(u._id)) || 0,
        email: u.email,
        source: "Website",
        verified: u.emailVerified===true,
        previousId:linked?.previousId,
        showroom: Boolean(linked?.previousId || linked?.sales),
        sales: linked?.sales || 0,
        enquiries: linked?.enquiries || 0,
      };
    }),
  ];
}

export async function checkPhone(db, phone, exceptId, country) {
  const key = phoneKey(phone, country);
  if (db)
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "kc-contact:" + key,
    ]);
  const [local, users] = await Promise.all([
    db
      ? db.query(
          'SELECT phone,"mongoUserId" FROM "Customer" WHERE phone IS NOT NULL AND ("mongoUserId" IS DISTINCT FROM $1 OR $1 IS NULL)',
          [exceptId ? String(exceptId) : null],
        )
      : { rows: [] },
    User.find(exceptId ? { _id: { $ne: exceptId } } : {})
      .select("phone country")
      .lean(),
  ]);
  if (
    [...local.rows, ...users].some((c) => phoneKey(c.phone, c.country) === key)
  )
    throw new SaleError(
      "This number is already registered. Search and select the existing customer.",
    );
}
export async function addCustomer(db, name, number, email = "") {
  email = String(email || "")
    .trim()
    .toLowerCase();
  if (
    email &&
    (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
  )
    throw new SaleError("Enter a valid email or leave it blank.");
  const phone = contactNumber(number);
  if (typeof name !== "string" || !name.trim() || name.length > 100)
    throw new SaleError("Enter the customer’s name.");
  await checkPhone(db, phone);
  const id = randomUUID();
  const {
    rows: [row],
  } = await db.query(
    `INSERT INTO "Customer"(id,"customerId",name,phone,email,"updatedAt") VALUES($1,$2,$3,$4,$5,now()) RETURNING id,"customerId",name,phone,email`,
    [id, await nextCustomerId(), name.trim(), phone, email || null],
  );
  return { ...row, key: "pos:" + id, source: "Showroom" };
}
export async function resolveContact(db, key) {
  if (!key) return null;
  if (key.startsWith("pos:")) {
    const {
      rows: [c],
    } = await db.query(
      'SELECT id,"customerId",name,phone FROM "Customer" WHERE id=$1 AND "mongoUserId" IS NULL AND "customerId"<>\'KC-WLK\'',
      [key.slice(4)],
    );
    if (c) return c;
  } else if (/^[a-f0-9]{24}$/i.test(key)) {
    const u = await User.findOne({ _id: key, role: { $ne: "admin" } })
      .select("customerId username phone country email role emailVerified")
      .lean();
    if (u && isCustomer(u)) {
      const {
        rows: [c],
      } = await db.query(
        `INSERT INTO "Customer"(id,"mongoUserId","customerId",name,email,phone,"updatedAt")
     VALUES($1,$2,$3,$4,$5,$6,now()) ON CONFLICT ("mongoUserId") DO NOTHING RETURNING id,"customerId",name,phone`,
        [
          randomUUID(),
          key,
          u.customerId || "WEB-" + key,
          u.username,
          u.email,
          "+" + phoneKey(u.phone, u.country),
        ],
      );
      if (c) return c;
      const existing = (
        await db.query(
          'SELECT id,"customerId" FROM "Customer" WHERE "mongoUserId"=$1',
          [key],
        )
      ).rows[0];
      if (existing)
        return {
          ...existing,
          name: u.username,
          phone: "+" + phoneKey(u.phone, u.country),
        };
    }
  }
  throw new SaleError("Select an existing customer.");
}
