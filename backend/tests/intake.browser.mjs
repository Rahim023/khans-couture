// Optional isolated integration runner. Run against a disposable PostgreSQL test URL,
// a temporary mongod on 27991 and Vite preview on 5189 pointing at 127.0.0.1:5000/api.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import cloudinary from "cloudinary";
import { createRequire } from "node:module";
import User from "../models/User.js";
import Product from "../models/Products.js";
import { database } from "../services/inventory.js";
import routes from "../routes/adminRoutes.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const schema = "kc_intake_" + randomUUID().replaceAll("-", "");
const url = new URL(process.env.KC_TEST_DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
url.searchParams.set("options", "-c search_path=" + schema);
Object.assign(process.env, {
  JWT_SECRET: randomUUID(),
  KC_INVENTORY_MODE: "setup",
  DATABASE_URL: url.href,
  CLOUDINARY_CLOUD_NAME: "test",
  CLOUDINARY_API_SECRET: "test",
  CLOUDINARY_API_KEY: "test",
});
const db = database();
let b,
  p,
  uploads = 0;
cloudinary.v2.uploader.upload_stream = (_, cb) => ({
  end: () => {
    uploads++;
    if (uploads === 2) return cb(new Error("Test failure"));
    cb(null, { secure_url: "/kc/ivory.webp", public_id: "fixture/" + uploads });
  },
});
try {
  await db.query("CREATE SCHEMA " + schema);
  await db.query(
    (
      await readFile(
        new URL(
          "../prisma/migrations/20261223_kc_v2_initial/migration.sql",
          import.meta.url,
        ),
        "utf8",
      )
    ).replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
  );
  await mongoose.connect("mongodb://127.0.0.1:27991/" + schema, {
    serverSelectionTimeoutMS: 4000,
  });
  const user = await User.create({
    role: "admin",
    username: "Rahim",
    password: randomUUID(),
    email: "admin@example.test",
    country: "India",
    postalCode: "100000",
    phone: "1234567890",
  });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });
  const app = express();
  app.use(cors(), express.json());
  let payload;
  app.post("/api/admin/intake", (req, res, next) => {
    payload = req.body;
    next();
  });
  app.use("/api/admin", routes);
  app.use((req, res) => res.json({ items: [] }));
  app.listen(5000, "127.0.0.1");
  b = await chromium.launch({
    executablePath: process.env.KC_BROWSER_PATH || undefined,
    args: ["--no-sandbox"],
  });
  p = await b.newPage({ viewport: { width: 1440, height: 1050 } });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  p.setDefaultTimeout(6500);
  await p.route("**/*", (r) =>
    r.request().url().startsWith("http://127.0.0.1") ? r.continue() : r.abort(),
  );
  await p.addInitScript(
    ({ token, id }) => {
      localStorage.token = token;
      localStorage.user = JSON.stringify({
        _id: id,
        role: "admin",
        username: "Rahim",
      });
    },
    { token, id: user.id },
  );
  const go = (tab) => p.goto("http://127.0.0.1:5189/admin?tab=" + tab);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const see = (text) => p.getByText(text, { exact: true }).first().waitFor();
  const photo = await readFile(
    new URL("../../frontend/public/kc/monogram.png", import.meta.url),
  );
  const files = (n) =>
    Array.from({ length: n }, (_, i) => ({
      name: "Suit" + (i + 1) + ".png",
      mimeType: "image/png",
      buffer: Buffer.concat([photo, Buffer.from(String(i))]),
    }));
  const fileInput = () => p.locator(".bi input[type=file]").first();
  const fit = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  await go("upload");
  await fileInput().setInputFiles(files(452));
  await see("113 product groups");
  await click("Preview groups →");
  await see("113 products · 452 photos");
  await fit();
  await click("Select Suit3.png");
  await click("Split here");
  await see("114 products · 452 photos");
  await click("Undo");
  await p.setViewportSize({ width: 390, height: 844 });
  await click("Select Suit3.png");
  await p.getByLabel("Move photo to product").selectOption("1");
  await see("5 photos");
  await fit();
  await click("Undo");
  console.log("PASS 452 photos, split / undo, mobile move");
  await go("upload");
  await p.setViewportSize({ width: 1440, height: 1050 });
  await fileInput().setInputFiles(files(8));
  await click("Preview groups →");
  await click("Product details →");
  await p.getByLabel("Product name", { exact: true }).nth(0).fill("Noor");
  await p.getByLabel("Product name", { exact: true }).nth(1).fill("Meher");
  await p.getByLabel("Selling price (₹)").first().fill("6499");
  await p.getByLabel("Cost (₹)").first().fill("4000");
  await click("Apply to selected");
  await click("Save local draft");
  await see("Draft saved on this device. No new photos uploaded.");
  await p.reload();
  await click("Resume draft");
  await click("Review batch →");
  assert.equal(uploads, 0);
  await p.getByLabel("Visibility").selectOption("published");
  await click("Publish 2");
  await see("Retry unfinished products");
  assert.equal(await Product.countDocuments(), 1);
  await click("Retry unfinished products");
  await see("Batch complete");
  assert.equal(await Product.countDocuments(), 2);
  assert.equal(uploads, 9);
  const repeat = () =>
    fetch("http://127.0.0.1:5000/api/admin/intake", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
    });
  assert.equal((await repeat()).status, 200);
  assert.equal((await db.query('SELECT * FROM "StockMovement"')).rowCount, 2);
  assert.equal(
    (
      await db.query(
        'SELECT * FROM "ProductReference" WHERE "costPriceInr"=4000',
      )
    ).rowCount,
    2,
  );
  console.log(
    "PASS local draft, Cloudinary failure retry, batch publish, cost, replay",
  );
  await go("products");
  await fileInput().setInputFiles(files(2));
  await p.getByLabel("Product name", { exact: true }).fill("Velvet");
  await p.getByLabel("Selling price (₹)").fill("3500");
  await p.getByLabel("Cost (₹)").fill("1800");
  await p.getByLabel("Stock type").selectOption("many");
  await p.getByLabel("Size", { exact: true }).nth(0).fill("M");
  await p.getByLabel("Size", { exact: true }).nth(1).fill("L");
  await click("Create product");
  await p.getByText(/Saved KC-/).waitFor();
  assert.equal(await Product.countDocuments({ status: "draft" }), 1);
  assert.equal((await db.query('SELECT * FROM "StockMovement"')).rowCount, 4);
  assert.deepEqual(errors, []);
  console.log("PASS single draft with two SKUs");
  await go("settings");
  await p.getByLabel("Fabric", { exact: true }).fill("chanderi");
  await p
    .locator(".bi-card")
    .filter({ has: p.getByLabel("Fabric", { exact: true }) })
    .getByRole("button", { name: "Add option" })
    .click();
  await see("Chanderi ×");
  await p.reload();
  await see("Chanderi ×");
  await go("inventory");
  await see("Potential gross profit");
  await p.getByLabel("Search inventory").fill("Velvet");
  await see("2 stock lines · Available = on hand − reserved");
  await fit();
  await p.setViewportSize({ width: 390, height: 844 });
  await fit();
  await p.getByLabel("Actions for KC-US-0003-01").selectOption("history");
  await see("Last 15 movements");
  await p.setViewportSize({ width: 1440, height: 1050 });
  await go("products");
  await p.getByLabel("Fabric / top", { exact: true }).fill("chanderi");
  await p.getByLabel("Embroidered?").selectOption("yes");
  await p.getByLabel("Embroidery type").fill("Hand embroidery");
  await p.getByLabel("Embroidered?").selectOption("no");
  assert.equal(await p.getByLabel("Embroidery type").count(), 0);
  await p.getByLabel("Selling price (₹)").fill("800");
  await p.getByLabel("Cost (₹)").fill("400");
  await p.getByText("Pricing and gross margin").first().click();
  await p.getByLabel("Markup on cost (%)").fill("50");
  await click("Calculate selling price");
  assert.equal(await p.getByLabel("Selling price (₹)").inputValue(), "600.00");
  console.log(
    "PASS persisted fabric, inventory filtering, mobile, movements, conditional embroidery and markup",
  );

  await go("upload");
  await fileInput().setInputFiles(files(452));
  await click("Preview groups →");
  await click("Product details →");
  await p.getByLabel("Cost (₹)").first().fill("2000");
  await p.getByLabel("Name blank rows (prefix)").fill("Silk");
  await p.getByLabel("Selling price (₹)").first().fill("5500");
  await click("Apply to selected");
  await click("Review batch →");
  await p
    .getByText(/KC-US-0004/)
    .first()
    .waitFor();
  await click("Create 113 drafts");
  await p
    .getByText("Batch complete", { exact: true })
    .waitFor({ timeout: 210000 });
  assert.equal(await Product.countDocuments({ status: "draft" }), 114);
  assert.equal((await db.query('SELECT * FROM "StockMovement"')).rowCount, 117);
  assert.equal(uploads, 453);
  assert.equal((await Product.findOne({ title: "Silk 113" })).images.length, 4);
  console.log("PASS 113 products and 452 photos end to end");
  await go("upload");
  await fileInput().setInputFiles(files(3));
  await p.getByText("Group manually", { exact: true }).click();
  await click("Preview groups →");
  await click("Merge next");
  await see("2 products · 3 photos");
  await click("Product details →");
  await p.getByLabel("Include product 2").uncheck();
  await p.getByLabel("Cost (₹)").first().fill("2000");
  await p.getByLabel("Name blank rows (prefix)").fill("Garden");
  await p.getByLabel("Selling price (₹)").first().fill("5100");
  await click("Apply to selected");
  await click("Review batch →");
  await click("Create 1 drafts");
  await see("Batch complete");
  await click("Continue unselected products");
  await see("1–1 of 1 products");
  assert.equal(await Product.countDocuments({ status: "draft" }), 115);
  assert.deepEqual(errors, []);
  console.log("PASS manual grouping, selective submission and retained draft");
  await go("upload");
  const folder = await mkdtemp(join(tmpdir(), "kc-photos-"));
  try {
    for (const name of ["Sage", "Wine"]) {
      await mkdir(join(folder, name));
      for (const file of files(name === "Sage" ? 2 : 3))
        await writeFile(join(folder, name, file.name), file.buffer);
    }
    await p.locator("input[webkitdirectory]").setInputFiles(folder);
    await see("2 product groups");
    await click("Preview groups →");
    await see("2 products · 5 photos");
    await click("Product details →");
    assert.deepEqual(
      await p
        .getByLabel("Product name", { exact: true })
        .evaluateAll((nodes) => nodes.map((n) => n.value).sort()),
      ["Sage", "Wine"],
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  console.log("PASS grouping by folder with uneven counts");
  const save = Product.updateOne;
  payload = { ...payload, id: randomUUID(), title: "Recovery test" };
  Product.updateOne = async () => {
    throw Error("Simulated failure after stock commit");
  };
  assert.equal((await repeat()).status, 503);
  Product.updateOne = save;
  assert.equal(await Product.countDocuments({ title: "Recovery test" }), 0);
  const count = (await db.query('SELECT * FROM "StockMovement"')).rowCount;
  const replay = await Promise.all([repeat(), repeat()]);
  assert.deepEqual(
    replay.map((r) => r.status),
    [200, 200],
  );
  assert.equal(await Product.countDocuments({ title: "Recovery test" }), 1);
  assert.equal(
    (await db.query('SELECT * FROM "StockMovement"')).rowCount,
    count,
  );
  console.log("PASS Mongo outage recovery and concurrent retries");
} catch (e) {
  console.error(e);
  if (p) console.log((await p.locator("body").innerText()).slice(-750));
  process.exitCode = 1;
} finally {
  await b?.close();
  await mongoose.disconnect();
  await db.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
  await db.end();
  process.exit(process.exitCode || 0);
}
