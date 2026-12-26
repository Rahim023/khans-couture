// Read-only unless --apply is explicitly requested against both local development targets.
import "dotenv/config";
import mongoose from "mongoose";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { clean } from "../services/catalogueSettings.js";
import { database, mode } from "../services/inventory.js";
import { previewItem } from "../services/demoCatalogue.js";
const apply = process.argv.includes("--apply");
const normalize = (k, v) => (v ? clean(k, v) : v);
let db, client;
try {
  if (
    process.argv.slice(2).some((a) => !["--dry-run", "--apply"].includes(a)) ||
    (apply && process.argv.includes("--dry-run"))
  )
    throw Error("Choose --dry-run or --apply.");
  await mongoose.connect(process.env.MONGO_URL, {
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 6000,
  });
  db = database();
  client = await db.connect();
  const pg = (await client.query("SELECT current_database() name")).rows[0]
    .name;
  if (
    apply &&
    (mongoose.connection.name !== "KhansCouture_dev" ||
      pg !== "khans_couture_dev" ||
      process.env.NODE_ENV === "production" ||
      mode() !== "setup" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(process.env.DATABASE_URL).hostname,
      ))
  )
    throw Error(
      "Apply requires KhansCouture_dev, local khans_couture_dev and setup mode.",
    );
  const collection = mongoose.connection.db.collection("Products");
  const all = await collection.find({}).toArray();
  const products = all.filter((p) => !p.isDemo && !previewItem(String(p._id)));
  const { rows } =
    await client.query(`SELECT r."sourceId",r."productCode",r."sellingPriceInr",r."costPriceInr",v.id,v.size,v.colour,v.label,v.sku,i.quantity,i.reserved
 FROM "ProductReference" r LEFT JOIN "ProductVariant" v ON v."productId"=r.id LEFT JOIN "Inventory" i ON i."variantId"=v.id AND i."productId"=r.id WHERE r."sourceType"='products'`);
  const changes = [],
    issues = [],
    codes = new Map();
  for (const p of products) {
    const code = p.productCode?.trim().toLowerCase();
    codes.set(code, 1 + (codes.get(code) || 0));
  }
  for (const p of products) {
    const list = rows.filter((v) => v.sourceId === String(p._id));
    const flags = [],
      patch = {},
      variants = [],
      keys = new Set();
    if (!p.productCode || String(p._id) === p.productCode)
      flags.push("Review legacy product code");
    if (codes.get(p.productCode?.trim().toLowerCase()) > 1)
      flags.push("Duplicate product code");
    if (!p.img && !p.images?.some((i) => i.url)) flags.push("Missing photo");
    if (
      p.images?.length &&
      (p.images.filter((i) => i.isPrimary).length !== 1 ||
        p.images.find((i) => i.isPrimary)?.url !== p.img)
    )
      flags.push("Cover mismatch");
    if (!list.length || list.some((v) => !v.sku || v.quantity == null))
      flags.push("Missing SKU or inventory");
    if (list.some((v) => v.costPriceInr == null || Number(v.costPriceInr) <= 0))
      flags.push("Missing cost");
    if (
      list.some(
        (v) =>
          v.productCode !== p.productCode ||
          Number(v.sellingPriceInr) !== Number(p.price),
      )
    )
      flags.push("Reference mismatch");
    if (
      list.length &&
      list.reduce((n, v) => n + Number(v.quantity) - Number(v.reserved), 0) !==
        p.stock
    )
      flags.push("Available stock differs");
    for (const [field, kind] of [
      ["sizes", "size"],
      ["colours", "colour"],
    ]) {
      if (!Array.isArray(p[field])) continue;
      const values = [...new Set(p[field].map((v) => normalize(kind, v)))];
      if (JSON.stringify(values) !== JSON.stringify(p[field]))
        patch[field] = values;
      const pgOptions = new Set(
        list.map((v) => normalize(kind, v[kind])).filter(Boolean),
      );
      if (
        list.length &&
        (values.length !== pgOptions.size ||
          values.some((v) => !pgOptions.has(v)))
      )
        flags.push(field + " differ by database");
    }
    let collision = false;
    for (const v of list.filter((v) => v.id)) {
      const size = normalize("size", v.size),
        colour = normalize("colour", v.colour);
      const key = JSON.stringify([size || "", colour || ""]);
      if (keys.has(key)) collision = true;
      keys.add(key);
      if (v.size !== size || v.colour !== colour)
        variants.push({
          before: v,
          size,
          colour,
          label: [size, colour].filter(Boolean).join(" / ") || "Standard",
        });
    }
    if (collision) flags.push("Variant collision — skipped");
    else if (variants.length || Object.keys(patch).length)
      changes.push({ before: p, patch, variants });
    if (flags.length)
      issues.push({
        product: p.title,
        code: p.productCode,
        review: flags.join(", "),
      });
  }
  for (const id of new Set(rows.map((v) => v.sourceId)))
    if (!all.some((p) => String(p._id) === id) && !previewItem(id))
      issues.push({ code: id, review: "Missing Mongo product" });
  console.log(
    mongoose.connection.name,
    pg,
    mode(),
    products.length,
    "non-demo products including drafts",
  );
  console.table(issues);
  console.table(
    changes.map((c) => ({
      product: c.before.title,
      updates: JSON.stringify(c.patch),
      variants: c.variants
        .map((v) => v.before.sku + " → " + v.label)
        .join(", "),
    })),
  );
  if (!apply) console.log("Dry run. No database records changed.");
  else if (changes.length) {
    const dir = join(homedir(), "KC-backups");
    await mkdir(dir, { recursive: true });
    const file = join(dir, "catalogue-" + Date.now() + ".json");
    await writeFile(file, JSON.stringify({ changes }, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    console.log("Backup", file);
    for (const { before, patch, variants } of changes) {
      await client.query("BEGIN");
      try {
        for (const v of variants) {
          const result = await client.query(
            'UPDATE "ProductVariant" SET size=$1,colour=$2,label=$3,"updatedAt"=now() WHERE id=$4 AND size IS NOT DISTINCT FROM $5 AND colour IS NOT DISTINCT FROM $6 AND label IS NOT DISTINCT FROM $7',
            [
              v.size,
              v.colour,
              v.label,
              v.before.id,
              v.before.size,
              v.before.colour,
              v.before.label,
            ],
          );
          if (!result.rowCount)
            throw Error("Variant changed. Run the audit again.");
        }
        if (Object.keys(patch).length) {
          const filter = {
            _id: before._id,
            isDemo: { $ne: true },
            ...Object.fromEntries(
              Object.keys(patch).map((k) => [k, before[k]]),
            ),
          };
          const result = await collection.updateOne(filter, {
            $set: patch,
            $currentDate: { updatedAt: true },
          });
          if (!result.matchedCount)
            throw Error("Product changed. Run the audit again.");
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    }
    console.log("Updated size and colour spelling only. Repeat the dry run.");
  } else console.log("No automatic changes needed.");
} catch (e) {
  console.error(
    e.message?.replace(
      /(mongodb(?:\+srv)?|postgres(?:ql)?):\/\/\S+/gi,
      "[connection]",
    ),
  );
  process.exitCode = 1;
} finally {
  client?.release();
  await db?.end();
  await mongoose.disconnect();
}
