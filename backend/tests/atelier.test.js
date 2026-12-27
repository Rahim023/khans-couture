import {adminBusiness,publicBusiness} from "../services/businessSettings.js";
import {businessReport} from "../services/businessReport.js";
import jwt from "jsonwebtoken";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import express from "express";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { database } from "../services/inventory.js";
import { nextCustomerId } from "../services/idService.js";
import User from "../models/User.js";
import { atelierAdmin, publicEnquiries } from "../routes/atelierRoutes.js";
const url = process.env.KC_TEST_DATABASE_URL,
  mongo = process.env.KC_TEST_MONGO_URL;
test(
  "Studio intake, duplicate prevention, directory, approval and payment",
  { skip: !url || !mongo },
  async (t) => {
    const ns = "studio_" + randomUUID().replaceAll("-", "");
    const pgdb = new pg.Client({ connectionString: url });
    await pgdb.connect();
    await pgdb.query("CREATE SCHEMA " + ns);
    const testUrl = new URL(url);
    testUrl.searchParams.set("options", "-c search_path=" + ns);
    process.env.DATABASE_URL = testUrl.href;
    process.env.KC_INVENTORY_MODE = "postgres";
    await mongoose.connect(mongo, { dbName: ns });
    const app = express();
    app.use(express.json());
    app.use("/enquiries", publicEnquiries);
    process.env.JWT_SECRET = randomUUID();
    const admin = await User.collection.insertOne({
      username: "Test admin",
      role: "admin",
      email: "admin@example.org",
      customerId: "testAdmin",
    });
    let token = "";
    app.get("/business-settings",publicBusiness);
    app.put("/admin/business-settings",protect,requireAdmin,adminBusiness);
    app.get("/admin/business-settings",protect,requireAdmin,adminBusiness);
    app.get("/admin/business-report",protect,requireAdmin,businessReport);
    app.use("/admin", protect, requireAdmin, atelierAdmin);
    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
      server.close();
      await database().end();
      await pgdb.query("DROP SCHEMA " + ns + " CASCADE");
      await pgdb.end();
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    for (const m of [
      "20261223_kc_v2_initial",
      "20261226_pos_sales",
      "20261227_atelier",
    ])
      await database().query(
        await readFile(
          new URL(
            "../prisma/migrations/" + m + "/migration.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
    async function call(path, b, status = 200, method = b ? "POST" : "GET") {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + path,
        {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? "Bearer " + token : "",
          },
          body: b ? JSON.stringify(b) : undefined,
        },
      );
      const data = await res.json();
      assert.equal(res.status, status, JSON.stringify(data));
      return data;
    }
    const phone = "9876543210",
      name = "Nadia";
    const uid = await nextCustomerId();
    const web = await User.collection.insertOne({
      username: "Web",
      phone: "9111111111",
      customerId: uid,
      role: "customer",
      email: "testing@example.org",
    });
    await call("/admin/enquiries", null, 401);
    token = jwt.sign({ id: web.insertedId }, process.env.JWT_SECRET);
    process.env.ADMIN_EMAILS = "";
    await call("/admin/customers", null, 403);
    await call("/admin/business-report",null,403);
    await call("/admin/business-settings",{},403,"PUT");
    token = jwt.sign({ id: admin.insertedId }, process.env.JWT_SECRET);
    const c = await call("/admin/customers", { phone, name });
    assert.notEqual(c.customerId, uid);
    await call("/admin/customers", { phone: "+91 " + phone, name }, 409);
    assert.equal((await call("/admin/customers")).length, 2);
    const settingsPath="/admin/business-settings";
    const values={name:"KC",address:"Punjab",terms:"Terms",methods:["Cash"],cad:62,usd:83,whatsapp:"+91 9876543210"};
    const saveSettings=(v,status=200,revision="")=>call(settingsPath,{revision,values:v},status,"PUT");
    await saveSettings({...values,instagram:"https://instagram.com.example.org/profiles"},400);
    await saveSettings({...values,cad:0},400);
    await saveSettings({...values,methods:[]},400);
    const savedSettings=await saveSettings(values);
    await saveSettings(values,409);
    assert.equal((await call(settingsPath)).values.terms,"Terms");
    const publicShop=await call("/business-settings");
    assert.equal(publicShop.whatsapp,"919876543210");
    assert.equal(publicShop.terms,undefined);
    assert.equal(publicShop.revision,undefined);
    await saveSettings({...values,methods:["Cash","Card","UPI"]},200,savedSettings.revision);
    await call("/admin/business-report?preset=invalid",null,400);
    assert.equal((await call("/admin/business-report")).totals.sales,0);
    const b = {
      key: randomUUID(),
      details: {
        "Full name": name,
        "WhatsApp number": phone,
        Garment: "Lehenga",
      },
      kind: "bridal",
      consent: true,
    };
    await call("/enquiries", b, 409);
    Object.assign(b.details, {
      "Wedding date": "2030-02-02",
      "Needed by": "2030-02-01",
    });
    const [a, r] = await Promise.all([
      call("/enquiries", b),
      call("/enquiries", b),
    ]);
    assert.equal(a.reference, r.reference);
    const jobs = await call("/admin/enquiries");
    assert.equal(jobs.length, 1);
    assert.ok(jobs[0].followUp);
    assert.ok(!jobs[0].requestKey);
    const path = "/admin/enquiries/" + jobs[0].id;
    const edit = {
      version: 0,
      stage: "stitching",
      customerKey: c.key,
      accepted: true,
      promised: "2030-01-01",
      quote: "7000",
      payment: "1000",
      method: "Cash",
      received: true,
    };
    await call(path, edit, 200, "PATCH");
    await call(path, edit, 409, "PATCH");
    await call(path, { ...edit, version: 1, stage: "delivered" }, 409, "PATCH");
    await call(
      path,
      { ...edit, version: 1, stage: "delivered", payment: "6000" },
      200,
      "PATCH",
    );
    assert.equal(
      (await database().query('SELECT status FROM "TailoringOrder"')).rows[0]
        .status,
      "delivered",
    );
    await call("/admin/enquiries", {
      ...b,
      key: randomUUID(),
      kind: "regular",
      consent: false,
      customerKey: c.key,
    });
    const latest = (await call("/admin/enquiries"))[0];
    assert.equal(latest.followUp, null);
    assert.equal(latest.source, "showroom");
    const base = "/admin/customers/" + encodeURIComponent(c.key);
    const note = { key: randomUUID(), note: "Prefers evening fittings" };
    token = jwt.sign({ id: web.insertedId }, process.env.JWT_SECRET);
    await call(base + "/profile", null, 403);
    await call(base + "/notes", note, 403);
    await call("/admin/leads", null, 403);
    token = jwt.sign({ id: admin.insertedId }, process.env.JWT_SECRET);
    const before = await call(base + "/profile");
    assert.equal(before.jobs.length, 2);
    assert.equal(
      before.jobs.some((j) => Number(j.paid) === 700000),
      true,
    );
    assert.ok(!JSON.stringify(before).includes("WhatsApp number"));
    await Promise.all([
      call(base + "/notes", note),
      call(base + "/notes", note),
    ]);
    await call(base + "/notes", { ...note, note: "overwrite" }, 409);
    assert.equal((await call(base + "/profile")).notes.length, 1);
    await call("/enquiries", { ...b, key: randomUUID() });
    await call("/enquiries", { ...b, key: randomUUID() });
    const remaining = await call("/admin/leads");
    assert.equal(remaining.length, 2);
    const link = "/admin/leads/" + remaining[0].id + "/link";
    const check = {
      version: remaining[0].version,
      customerKey: c.key,
      confirmed: true,
    };
    await call(link, { ...check, confirmed: false }, 409);
    await call(link, { ...check, customerKey: String(web.insertedId) }, 409);
    await call(link, check);
    await call(link, check, 409);
    assert.equal((await call("/admin/leads")).length, 1);
    assert.equal((await call(base + "/profile")).jobs.length, 3);
    assert.equal((await call("/admin/customers")).length, 2);
    const savedId = randomUUID();
    await database().query(
      'INSERT INTO "Customer"(id,"mongoUserId","customerId",name,phone,"updatedAt") VALUES ($1,$2,$3,$4,$5,now())',
      [savedId, String(web.insertedId), uid, "Keep name", "1234567890"],
    );
    const webLead = {
      ...b,
      key: randomUUID(),
      kind: "regular",
      details: {
        ...b.details,
        "Full name": "Web",
        "WhatsApp number": "9111111111",
      },
    };
    await call("/admin/enquiries", {
      ...webLead,
      customerKey: String(web.insertedId),
    });
    assert.equal(
      (
        await database().query('SELECT name FROM "Customer" WHERE id=$1', [
          savedId,
        ])
      ).rows[0].name,
      "Keep name",
    );
    const webProfile = await call(
      "/admin/customers/" + web.insertedId + "/profile",
    );
    assert.equal(webProfile.jobs.length, 1);
    assert.equal(webProfile.notes.length, 0);
    const sid = randomUUID();
    await database().query(
      'INSERT INTO "Sale"(id,"customerId","invoiceNumber","idempotencyKey","subtotalInr","payableInr","updatedAt") VALUES ($1,$2,$3,$4,200,200,now())',
      [sid, c.id, "INV-11", randomUUID()],
    );
    await database().query(
      'INSERT INTO "Invoice"(id,"saleId","invoiceNumber",snapshot,"updatedAt") VALUES ($1,$2,$3,$4,now())',
      [
        randomUUID(),
        sid,
        "INV-11",
        { paid: 8000, due: 12000, privateField: "not shared" },
      ],
    );
    const inv = (await call(base + "/profile")).sales[0];
    assert.equal(Number(inv.due), 12000);
    assert.ok(!inv.privateField);
  },
);
