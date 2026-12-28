import User from "../models/User.js";
import {mode,database} from "./inventory.js";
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
export function customerLabel(accounts, showroom) {
  const known = new Set(accounts.map(a => String(a._id)));
  const count = accounts.filter(a => isCustomer(a) && a.customerId !== "KC-WLK").length +
    showroom.filter(c => c.customerId !== "KC-WLK" && !known.has(c.mongoUserId)).length;
  return count < 10 ? String(count) : (count - count % 10).toLocaleString("en-IN") + "+";
}
let pending, cached, until = 0;
async function count() {
  const [users, local] = await Promise.all([
    User.find().select("_id role email emailVerified customerId").lean(),
    mode() === "mongo" ? {rows:[]} : database().query('SELECT "customerId","mongoUserId" FROM "Customer"')
  ]);
  cached = customerLabel(users, local.rows);
  until = Date.now() + 30000;
  return cached;
}
export async function publicCount(req, res) {
  try {
    if (Date.now() >= until) await (pending ??= count().finally(() => { pending = null; }));
    res.set("Cache-Control","public, max-age=15").json({label:cached});
  } catch { res.sendStatus(503); }
}
