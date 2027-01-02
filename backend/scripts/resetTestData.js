import "dotenv/config";
import mongoose from "mongoose";
import pg from "pg";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { isCustomer } from "../services/customerCount.js";

function requireSafe(ok, message) {
  if (!ok) throw new Error(message);
}
export function checkTarget(env, client, db) {
  requireSafe(
    ["development", "test", undefined, ""].includes(env.NODE_ENV) &&
      env.ENABLE_DEMO_DATA !== "true",
    "Use development mode with ENABLE_DEMO_DATA disabled.",
  );
  requireSafe(
    db.databaseName === "KhansCouture_dev",
    "Expected MongoDB KhansCouture_dev.",
  );
  requireSafe(
    ["localhost", "127.0.0.1", "::1"].includes(client.host),
    "Expected local PostgreSQL.",
  );
}
export function lastCustomer(ids, prefix) {
  let last = 0;
  for (const id of ids) {
    if (!id?.startsWith(prefix)) continue;
    const suffix = id.slice(prefix.length);
    if (/^\d+$/.test(suffix)) last = Math.max(last, Number(suffix));
  }
  requireSafe(Number.isSafeInteger(last + 1), "Invalid customer counter.");
  return last;
}
const fullTables = [
  "Notification",
  "Return",
  "Payment",
  "Invoice",
  "SaleItem",
  "Sale",
  "Enquiry",
  "TailoringOrderItem",
  "TailoringOrder",
  "StockMovement",
  "Inventory",
  "ProductVariant",
  "ProductReference",
];
const related = {
  CustomerAddress: '"customerId" = ANY($1::text[])',
  MeasurementProfile: '"customerId" = ANY($1::text[])',
  Membership: '"customerId" = ANY($1::text[])',
  Referral: '"referrerId" = ANY($1::text[]) OR "referredId" = ANY($1::text[])',
  LoyaltyTransaction:
    '"customerId" = ANY($1::text[]) OR "saleId" IN (SELECT id FROM "Sale")',
  CouponRedemption:
    '"customerId" = ANY($1::text[]) OR "saleId" IN (SELECT id FROM "Sale")',
};
const collections = [
  "Products",
  "products",
  "signatures",
  "intakephotos",
  "productintakes",
  "invoicelinks",
  "carts",
  "Carts",
  "wishlists",
  "reviews",
  "orders",
  "customorders",
  "CustomOrders",
];
export async function plan(p, db, session, names) {
  const users = await db
    .collection("users")
    .find(
      {},
      {
        session,
        projection: {
          role: 1,
          email: 1,
          emailVerified: 1,
          isAdmin: 1,
          customerId: 1,
        },
      },
    )
    .sort({ _id: 1 })
    .toArray();
  const admins = users.filter((u) => u.isAdmin === true || !isCustomer(u));
  requireSafe(
    admins.length,
    "No admin found. Check ADMIN_EMAILS and database selection.",
  );
  const ids = admins.map((a) => String(a._id)),
    codes = admins.map((a) => a.customerId).filter(Boolean);
  const customers = (
    await p.query(
      'SELECT id,"customerId","mongoUserId" FROM "Customer" ORDER BY id',
    )
  ).rows;
  const keep = customers.filter(
    (c) =>
      c.customerId === "KC-WLK" ||
      ids.includes(c.mongoUserId) ||
      codes.includes(c.customerId),
  );
  const remove = customers.filter((c) => !keep.includes(c)).map((c) => c.id);
  const prefix = process.env.CUSTOMER_ID_PREFIX || "KC-1";
  const last = lastCustomer(
    [...codes, ...keep.map((c) => c.customerId)],
    prefix,
  );
  const sql = [
    ...Object.entries(related).map(([table, where]) => [
      table,
      " WHERE " + where,
      [remove],
    ]),
    ...fullTables.map((t) => [t, "", []]),
    ["Customer", " WHERE id=ANY($1::text[])", [remove]],
  ];
  const mongo = collections.filter((n) => names.has(n)).map((n) => [n, {}]);
  if (names.has("studionotes"))
    mongo.push([
      "studionotes",
      { customer: { $nin: [...ids, ...keep.map((c) => "pos:" + c.id)] } },
    ]);
  mongo.push([
    "users",
    {
      _id: { $in: users.filter((u) => !admins.includes(u)).map((u) => u._id) },
    },
  ]);
  const counters = await db.collection("sequences").find(
    { _id: /^product-KC-/ }, { session, projection: { _id: 1 } },
  ).sort({ _id: 1 }).toArray();
  const counts = {};
  for (const [table, where, args] of sql)
    counts["PG " + table] = (
      await p.query(
        'SELECT COUNT(*)::int AS n FROM "' + table + '"' + where,
        args,
      )
    ).rows[0].n;
  for (const [name, filter] of mongo)
    counts["Mongo " + name] = await db
      .collection(name)
      .countDocuments(filter, { session });
  requireSafe(
    !(
      await p.query(
        'SELECT 1 FROM "PurchaseItem" WHERE "productId" IS NOT NULL LIMIT 1',
      )
    ).rowCount,
    "Supplier purchases reference products. Reset stopped to protect those records.",
  );
  return {
    productKeys: counters.map(c => c._id),
    counts,
    ids,
    last,
    sql,
    mongo,
    keep,
    next: prefix + String(last + 1).padStart(4, "0"),
  };
}

export async function reset(client, p, db, names, preview) {
  const session = client.startSession();
  let committing = false;
  try {
    await p.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await p.query(
      "LOCK TABLE " +
        preview.sql
          .map(([t]) => '"' + t + '"')
          .concat('"PurchaseItem"')
          .join(",") +
        " IN EXCLUSIVE MODE NOWAIT",
    );
    session.startTransaction({
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
    const current = await plan(p, db, session, names);
    requireSafe(
      JSON.stringify(current) === JSON.stringify(preview),
      "Data changed since preview. Restart the preview.",
    );
    for (const [table, where, args] of current.sql) {
      const result = await p.query('DELETE FROM "' + table + '"' + where, args);
      requireSafe(
        result.rowCount === current.counts["PG " + table],
        "PostgreSQL count changed.",
      );
    }
    await p.query('ALTER SEQUENCE "KcPosInvoice" RESTART WITH 1');
    for (const [name, filter] of current.mongo) {
      const result = await db.collection(name).deleteMany(filter, { session });
      requireSafe(
        result.deletedCount === current.counts["Mongo " + name],
        "MongoDB count changed.",
      );
    }
    for (const [key, value] of [
      ["customer", current.last],
      ["order", 0],
      ["enquiry", 0],
      ["invoice-website",0],
      ...current.productKeys.map(key => [key, 0]),
    ])
      await db
        .collection("sequences")
        .updateOne(
          { _id: key },
          { $set: { value } },
          { upsert: true, session },
        );
    const after = await plan(p, db, session, names);
    requireSafe(
      JSON.stringify(after.ids) === JSON.stringify(current.ids) &&
        JSON.stringify(after.keep) === JSON.stringify(current.keep) &&
        Object.values(after.counts).every((n) => n === 0),
      "Verification failed.",
    );
    for (const key of ["customer","order","enquiry","invoice-website",...current.productKeys]) {
      const row = await db.collection("sequences").findOne({ _id: key }, { session });
      requireSafe(row?.value === (key === "customer" ? current.last : 0), "Counter mismatch.");
    }
    // No distributed transaction. Leave SQL changes uncommitted until Mongo succeeds.
    committing = true;
    await session.commitTransaction();
    await p.query("COMMIT");
  } catch (error) {
    if (committing)
      error.commitUncertain = true;
    if (committing)
      console.error(
        "Commit uncertain. Keep the backend stopped, preview both databases again and reconcile before restarting.",
      );
    await p.query("ROLLBACK").catch(() => {});
    if (session.inTransaction())
      await session.abortTransaction().catch(() => {});
    throw error;
  } finally {
    await session.endSession();
  }
}
export async function main(args) {
  requireSafe(
    !args.length || (args.length === 1 && args[0] === "--apply"),
    "Usage: node scripts/resetTestData.js [--apply]",
  );
  const { MONGO_URL, DATABASE_URL } = process.env;
  requireSafe(
    MONGO_URL && DATABASE_URL,
    "Missing MONGO_URL or DATABASE_URL. Run from backend using its .env.",
  );
  const m = new mongoose.mongo.MongoClient(MONGO_URL);
  const p = new pg.Client({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });
  const db = m.db();
  checkTarget(process.env, p, db);
  try {
    await p.connect();
    const {
      rows: [target],
    } = await p.query(
      "SELECT current_database() AS db,current_schema() AS schema, host(inet_server_addr()) AS host",
    );
    requireSafe(
      target.schema === "public" && ["127.0.0.1", "::1"].includes(target.host),
      "Expected local public schema.",
    );
    await p.query("SET search_path TO public");
    await m.connect();
    const names = new Set(
      (await db.listCollections({}, { nameOnly: true }).toArray()).map(
        (c) => c.name,
      ),
    );
    const preview = await plan(p, db, undefined, names);
    console.log(
      "MongoDB",
      m.options.srvHost || m.options.hosts[0].host,
      db.databaseName,
      "| PostgreSQL",
      p.host,
      p.port,
      target.db,
      target.schema,
    );
    console.log(
      "Records to delete (ALL rows shown, including any real data). No backup.",
    );
    console.table(preview.counts);
    console.log(
      "Admins retained:",
      preview.ids.length,
      "Next customer sequence:",
      preview.next,
      "Order:",
      (process.env.ORDER_ID_PREFIX || "ORD-1") + "0001",
      "Enquiry: ENQ-000001 | Invoices: INV-SR-000001 / INV-WEB-000001",
    );
    if (!args.length) return console.log("Preview only. No changes.");
    const phrase = "RESET " + db.databaseName + " " + target.db;
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      const answer = await rl.question(
        "Only if the backend is stopped and both databases contain test data only, type " +
          phrase +
          " to proceed: ",
      );
      if (answer !== phrase) return console.log("Cancelled. No changes.");
    } finally {
      rl.close();
    }
    await reset(m, p, db, names, preview);
    console.log("Reset committed in both databases.");
  } finally {
    await Promise.allSettled([m.close(), p.end()]);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(
      "Reset stopped.",
      e.constructor === Error
        ? e.message
        : "Check database access, migrations and transaction support.",
      e.code || "",
    );
    process.exitCode = 1;
  });
