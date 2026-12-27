import { randomUUID } from "node:crypto";
import User from "../models/User.js";
import { nextCustomerId } from "./idService.js";
import { phoneKey, validPhone, WALK_ID } from "./customerIdentity.js";
import { isCustomer } from "./studioCustomers.js";
import { SaleError } from "./pos.js";

export async function repairCustomer(db, id, body, actor) {
  const reject = (message) => {
    throw new SaleError(message);
  };
  if (
    !body ||
    !["assign", "link"].includes(body.action) ||
    !id.startsWith("pos:")
  )
    reject("Select a showroom record.");
  const row = (
    await db.query('SELECT * FROM "Customer" WHERE id=$1 FOR UPDATE', [
      id.slice(4),
    ])
  ).rows[0];
  if (
    !row ||
    row.mongoUserId ||
    row.customerId === WALK_ID ||
    row.customerId !== body.current
  )
    reject("This customer changed. Refresh the directory.");
  let customerId,
    userId = null;
  if (body.action === "assign") {
    if (!/^POS-/i.test(row.customerId))
      reject("This customer already has a permanent number.");
    customerId = await nextCustomerId();
    if (await User.exists({ customerId }))
      reject("Customer sequence needs review. Number already assigned.");
  } else {
    if (
      body.confirmed !== true ||
      !/^[a-f0-9]{24}$/i.test(body.webKey) ||
      typeof body.webKey !== "string"
    )
      reject("Confirm the identity of both customers first.");
    const key = phoneKey(row.phone);
    if (!validPhone(row.phone) || body.phone !== key)
      reject("Refresh the phone details before linking.");
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "kc-contact:" + key,
    ]);
    const user = await User.findById(body.webKey)
      .select("username customerId phone country email role emailVerified")
      .lean();
    if (
      !user ||
      !isCustomer(user) ||
      user.emailVerified !== true ||
      !user.customerId ||
      user.customerId === WALK_ID ||
      user.customerId !== body.webCode ||
      key !== phoneKey(user.phone, user.country)
    )
      reject(
        "Check the verified website account and phone number before linking.",
      );
    userId = String(user._id);
    customerId = user.customerId;
  }
  const conflict = await db.query(
    'SELECT id FROM "Customer" WHERE id<>$1 AND ("customerId"=$2 OR "mongoUserId"=$3)',
    [row.id, customerId, userId],
  );
  if (conflict.rows.length)
    reject(
      "This account already has a separate showroom record. Review both histories before linking.",
    );
  // The internal primary key and all foreign keys stay intact. No historical invoice is rewritten.
  await db.query(
    'UPDATE "Customer" SET "customerId"=$1,"mongoUserId"=$2,"updatedAt"=now() WHERE id=$3',
    [customerId, userId, row.id],
  );
  await db.query(
    `INSERT INTO "AuditLog"(id,"actorId",action,"entityType","entityId","beforeJson","afterJson")
    VALUES($1,$2,$3,'Customer',$4,$5,$6)`,
    [
      randomUUID(),
      actor,
      "customer." + body.action,
      row.id,
      { customerId: row.customerId },
      { customerId, mongoUserId: userId },
    ],
  );
  return { customerId };
}
