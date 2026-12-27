import { randomUUID } from "node:crypto";
import User from "../models/User.js";
import { nextCustomerId } from "./idService.js";
import { SaleError } from "./pos.js";

export const digits = (v) => String(v || "").replace(/\D/g, "");
export function contactNumber(v) {
  const phone = digits(v);
  if (typeof v !== "string") throw new SaleError("Enter a mobile number.");
  if (!/^\+?[\d ()-]{7,30}$/.test(String(v)) || !/^\d{7,15}$/.test(phone))
    throw new SaleError(
      "Enter a valid phone number including the country code.",
    );
  return phone;
}
// A locally entered ten-digit showroom mobile defaults to India.
export const phoneKey = (v) =>
  digits(v).length === 10 ? "91" + digits(v) : digits(v);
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
  const [accounts, local] = await Promise.all([
    User.find()
      .select("_id username phone email customerId role emailVerified")
      .lean(),
    db.query(`SELECT c.id,c."customerId",c."mongoUserId",c.name,c.phone,c.email,
 (SELECT count(*)::int FROM "Sale" s WHERE s."customerId"=c.id AND s.status NOT IN ('returned','cancelled')) AS sales,
 (SELECT count(*)::int FROM "Enquiry" e WHERE e."customerId"=c.id) AS enquiries
 FROM "Customer" c ORDER BY c."createdAt" DESC`),
  ]);
  const byWeb = new Map(
    local.rows.filter((x) => x.mongoUserId).map((x) => [x.mongoUserId, x]),
  );
  const known = new Set(accounts.map((u) => String(u._id)));
  return [
    ...local.rows
      .filter((c) => !known.has(c.mongoUserId))
      .map((c) => ({
        ...c,
        key: "pos:" + c.id,
        source: c.mongoUserId ? "Previous account" : "Showroom",
      })),
    ...accounts.filter(isCustomer).map((u) => {
      const linked = byWeb.get(String(u._id));
      return {
        key: String(u._id),
        id: linked?.id,
        customerId: u.customerId || linked?.customerId,
        name: u.username,
        phone: u.phone,
        email: u.email,
        source: "Website",
        sales: linked?.sales || 0,
        enquiries: linked?.enquiries || 0,
      };
    }),
  ];
}

export async function checkPhone(db, phone) {
  const key = phoneKey(phone);
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    "kc-contact:" + key,
  ]);
  const [local, users] = await Promise.all([
    db.query('SELECT phone FROM "Customer" WHERE phone IS NOT NULL'),
    User.find().select("phone").lean(),
  ]);
  if ([...local.rows, ...users].some((c) => phoneKey(c.phone) === key))
    throw new SaleError(
      "This number is already registered. Search and select the existing customer.",
    );
}
export async function addCustomer(db, name, number) {
  const phone = contactNumber(number);
  if (typeof name !== "string" || !name.trim() || name.length > 100)
    throw new SaleError("Enter the customer’s name.");
  await checkPhone(db, phone);
  const id = randomUUID();
  const {
    rows: [row],
  } = await db.query(
    `INSERT INTO "Customer"(id,"customerId",name,phone,"updatedAt") VALUES($1,$2,$3,$4,now()) RETURNING id,"customerId",name,phone`,
    [id, await nextCustomerId(), name.trim(), phoneKey(phone)],
  );
  return { ...row, key: "pos:" + id, source: "Showroom" };
}
export async function resolveContact(db, key) {
  if (!key) return null;
  if (key.startsWith("pos:")) {
    const {
      rows: [c],
    } = await db.query(
      'SELECT id,"customerId",name,phone FROM "Customer" WHERE id=$1 AND "mongoUserId" IS NULL',
      [key.slice(4)],
    );
    if (c) return c;
  } else if (/^[a-f0-9]{24}$/i.test(key)) {
    const u = await User.findOne({ _id: key, role: { $ne: "admin" } })
      .select("customerId username phone email role emailVerified")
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
          u.phone,
        ],
      );
      if (c) return c;
      const existing = (
        await db.query(
          'SELECT id,"customerId" FROM "Customer" WHERE "mongoUserId"=$1',
          [key],
        )
      ).rows[0];
      if (existing) return { ...existing, name: u.username, phone: u.phone };
    }
  }
  throw new SaleError("Select an existing customer.");
}
