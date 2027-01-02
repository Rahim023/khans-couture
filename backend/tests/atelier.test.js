import pos from "../routes/posRoutes.js";
import {openInvoice} from "../services/invoiceDelivery.js";
import request from "supertest";
import cloudinary from "cloudinary";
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
    app.post("/invoice-download",openInvoice);
    app.use("/admin/pos",protect,requireAdmin,pos);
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
        Garment: "Lehenga", "Item 2":"Blouse",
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
    assert.match(a.reference, /^ENQ-/);
    await call(path, {...edit, payment:""}, 409, "PATCH");
    assert.equal((await call("/admin/enquiries"))[0].work.orderId, undefined);
    const issued = await call(path, {...edit,addItems:["Cape"]}, 200, "PATCH");
    assert.deepEqual((await database().query('SELECT "outfitType" FROM "TailoringOrderItem" ORDER BY 1')).rows.map(x=>x.outfitType),["Blouse","Cape","Lehenga"]);
    assert.match(issued.orderId, /^ORD-/);
    assert.ok(issued.invoiceNumber);
    const { downloadOrderInvoice } = await import("../services/orderInvoice.js");
    app.get("/invoice/:orderId",protect,downloadOrderInvoice);
    await request(app).get("/invoice/"+issued.orderId).set("Authorization","Bearer "+token).expect(200).expect("Content-Type",/pdf/);
    await request(app).get("/invoice/"+issued.orderId).set("Authorization","Bearer "+jwt.sign({id:web.insertedId},process.env.JWT_SECRET)).expect(404);
    await call(path, {...edit, version:1, quote:"8000"},409,"PATCH");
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
    await t.test("Registered invoice links require staff, check the current recipient and expire", async()=>{
      const snapshot={id:sid,number:"INV-11",date:new Date().toISOString(),
        buyer:{type:"Registered",customerId:c.customerId,phone,name},
        lines:[],payments:{Cash:8000},gross:20000,discount:0,billDiscount:0,total:20000,paid:8000,due:12000};
      const saveSnapshot=doc=>database().query('UPDATE "Invoice" SET snapshot=$1 WHERE "saleId"=$2',[doc,sid]);
      await saveSnapshot(snapshot);
      const route="/admin/pos/sales/"+sid+"/link";
      const api=request(app),staff="Bearer "+token;
      const make=()=>api.post(route).set("Authorization",staff).send({phone:"91"+phone});
      await api.post(route).send({phone:"91"+phone}).expect(401);
      await api.post(route).set("Authorization",staff).send({phone:"919999999999"}).expect(409);
      const {body}=await make().expect(200);
      const download=()=>api.post("/invoice-download").send({token:body.token});
      const pdf=await download().expect(200).expect("Content-Type",/application\/pdf/);
      assert.equal(pdf.body.subarray(0,4).toString(),"%PDF");
      await api.post("/invoice-download").send({token:"x".repeat(43)}).expect(404);
      await saveSnapshot({...snapshot,cancelled:true});
      await download().expect(404);
      await make().expect(409);
      await saveSnapshot({...snapshot,buyer:{...snapshot.buyer,customerId:"KC-WLK"}});
      await make().expect(409);
      await saveSnapshot(snapshot);
      await mongoose.model("InvoiceLink").updateMany({saleId:sid},{expiresAt:new Date(0)});
      await download().expect(404);
    });
    await t.test("Direct bridal order with inline visitor is atomic and retry safe",async()=>{
      const body={key:randomUUID(),customerKey:"new",name:"Bride",phone:"9123456780",
        kind:"bridal",details:{Garment:"Lehenga","Needed by":"2030-01-01","Wedding date":"2030-01-02"},
        quote:"40000",payment:"5000",method:"UPI",received:true};
      const path="/admin/showroom-orders";
      await call(path,{...body,payment:"50000"},409);
      const [first,retry]=await Promise.all([call(path,body),call(path,body)]);
      assert.equal(first.orderId,retry.orderId);
      assert.match(first.invoiceNumber,/^KC-INV-\d{4,}$/);
      const entry=(await call("/admin/pos/invoices")).find(i=>i.orderId===first.orderId);
      assert.equal(entry.source,"showroom");
      assert.equal(entry.due,3500000);
      const result=await call("/admin/pos/sales/order:"+first.orderId+"/link",{phone:"91"+body.phone});
      await request(app).post("/invoice-download").send({token:result.token}).expect(200).expect("Content-Type",/pdf/);
      const feed=await call("/admin/pos/activity");
      assert.ok(feed.sales.some(([k])=>k.startsWith("t")));
      const existing=(await call("/admin/customers")).find(p=>p.name===body.name);
      const next=await call(path,{...body,key:randomUUID(),customerKey:existing.key,kind:"regular",
        details:{Garment:"Kurta","Item 2":"Sharara","Needed by":"2030-02-01"}});
      assert.notEqual(next.orderId,first.orderId);
      const match=(await call("/admin/enquiries")).find(x=>x.work.orderId===next.orderId);
      assert.equal(match.work.invoice.lines[0].name,"Kurta + Sharara");
      assert.equal((await database().query('SELECT id FROM "TailoringOrderItem" WHERE "tailoringId"=$1',[match.tailoringId])).rowCount,2);
      assert.equal((await call("/admin/customers")).filter(p=>p.name===body.name).length,1);
    });
    await t.test("Private bridal and custom references, retry safety and failed upload rollback",async()=>{
      Object.assign(process.env,{CLOUDINARY_CLOUD_NAME:"fake",CLOUDINARY_API_KEY:"fake",CLOUDINARY_API_SECRET:"fake"});
      const photos=cloudinary.v2.uploader;
      let uploads=0,fail=false,removed=0;
      t.mock.method(photos,"upload",async(path,opts)=>{
        uploads++;
        assert.equal(opts.type,"authenticated");
        if(fail&&uploads%2===0)throw Error();
        return {public_id:opts.public_id,type:opts.type};
      });
      t.mock.method(photos,"destroy",async()=>removed++);
      t.mock.method(globalThis,"fetch",async url=>{
        assert.match(url,/image\/authenticated\/s--/);
        return new Response("photo",{headers:{"Content-Type":"image/jpeg"}});
      });
      const api=request(app),staff="Bearer "+token,client="Bearer "+jwt.sign({id:web.insertedId},process.env.JWT_SECRET);
      const file=await readFile(new URL("../assets/kc-monogram.png",import.meta.url));
      const send=(payload,auth=staff)=>api.post("/enquiries").set("Authorization",auth)
        .field("payload",JSON.stringify({...payload,photoCount:2})).attach("design",file,"design.png").attach("colour",file,"sample.png");
      const bridal={...b,key:randomUUID()};
      await send(bridal,"").expect(401);
      await api.post("/enquiries").send(bridal).expect(401);
      assert.equal(uploads,0);
      const {body:{reference}}=await send(bridal).expect(200);
      assert.equal((await send(bridal)).body.reference,reference);
      assert.equal(uploads,2);
      const path="/enquiries/"+reference+"/photos/0";
      await api.get(path).expect(401);
      await api.get(path).set("Authorization",staff).expect(200);
      const own = (await api.get("/enquiries/mine").set("Authorization",staff).expect(200)).body;
      assert.ok(own.some(e=>e.reference===reference));
      assert.equal((await database().query('SELECT "customerId" FROM "Enquiry" WHERE reference=$1',[reference])).rows[0].customerId,null);
      await api.get(path).set("Authorization",client).expect(404);
      await api.get("/admin"+path).set("Authorization",client).expect(403);
      await api.get("/admin"+path+"?thumb=1").set("Authorization",staff).expect(200);
      const {body:job}=await send({...webLead,key:randomUUID()},client).expect(200);
      await api.get("/enquiries/"+job.reference+"/photos/1").set("Authorization",client).expect(200);
      const customerList=(await api.get("/enquiries/mine").set("Authorization",client)).body;
      assert.ok(!customerList.some(e=>e.reference===reference));
      assert.ok(!(await api.get("/enquiries/mine").set("Authorization",staff)).body.some(e=>e.reference===job.reference));
      const mine=customerList.find(e=>e.reference===job.reference);
      assert.deepEqual(mine.photos.map(p=>p.group),["design","colour"]);
      assert.ok(!mine.photos[0].id);
      fail=true;
      const key=randomUUID();
      await send({...b,key}).expect(409);
      assert.equal(removed,1);
      assert.equal((await database().query('SELECT * FROM "Enquiry" WHERE "requestKey"=$1',[key])).rowCount,0);
    });

  },
);
