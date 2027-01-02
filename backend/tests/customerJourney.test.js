import newsletterRoutes from "../routes/newsletterRoutes.js";
import {maintenance} from "../services/adminReset.js";
import cloudinary from "cloudinary";
import { Writable } from "node:stream";
import mediaRoutes from "../routes/websiteMedia.js";
import Order from "../models/orders.js";
import { recoverStockChanges } from "../services/websiteStock.js";
import shop from "../routes/shopRoutes.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import dns from "node:dns/promises";
import pg from "pg";
import express from "express";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import auth from "../routes/authRoutes.js";
import {publicEnquiries} from "../routes/atelierRoutes.js";
import orders from "../routes/orderRoutes.js";
import cart from "../routes/cartRoutes.js";
import wishlist from "../routes/wishlistRoutes.js";
import reviews from "../routes/reviews.js";
import adminRoutes from "../routes/adminRoutes.js";
import { database } from "../services/inventory.js";
import User from "../models/User.js";
import Product from "../models/Products.js";

const dbUrl = process.env.KC_TEST_DATABASE_URL,
  mongo = process.env.KC_TEST_MONGO_URL;
test(
  "Customer signup through website order, admin collection, delivery and verified review",
  { skip: !dbUrl || !mongo },
  async (t) => {
    const ns = "journey_" + randomUUID().replaceAll("-", "");
    const db = new pg.Client({ connectionString: dbUrl });
    await db.connect();
    await db.query("CREATE SCHEMA " + ns);
    const url = new URL(dbUrl);
    url.searchParams.set("options", "-c search_path=" + ns);
    Object.assign(process.env, {
      DATABASE_URL: url.href,
      KC_INVENTORY_MODE: "postgres",
      JWT_SECRET: randomUUID(),
      ADMIN_EMAILS: "",
      EMAIL_HOST: "localhost",
      EMAIL_PORT: "2525",
      EMAIL_FROM: "qa@store.test",
      EMAIL_USER: "qa",
      EMAIL_PASS: randomUUID(),
    });
    let server,
      mail,
      offline = false;
    t.after(async () => {
      server?.close();
      await database().end();
      await db.query("DROP SCHEMA " + ns + " CASCADE");
      await db.end();
      if (mongoose.connection.name === ns)
        await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    t.mock.method(dns, "resolveMx", async () => [
      { exchange: "mail.store.test" },
    ]);
    t.mock.method(nodemailer, "createTransport", () => ({
      sendMail: async (message) => {
        if (offline) throw Error("Test SMTP offline");
        mail = message;
        return { messageId: "test" };
      },
    }));
    await mongoose.connect(mongo, { dbName: ns });
    for (const folder of [
      "20261223_kc_v2_initial",
      "20261226_pos_sales",
      "20261227_atelier",
    ]) {
      const sql = await readFile(
        new URL(
          "../prisma/migrations/" + folder + "/migration.sql",
          import.meta.url,
        ),
        "utf8",
      );
      await database().query(
        sql.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
      );
    }
    await Product.collection.insertOne({
      _id: "qa-noor",
      title: "Noor",
      price: 100,
      status: "published",
      img: "/noor.jpg",
      category: "Kurti",
      collections: ["ready-to-wear"],
    });
    await database()
      .query(`INSERT INTO "ProductReference"(id,"sourceType","sourceId","productCode",title,"sellingPriceInr","costPriceInr","updatedAt") VALUES('p','products','qa-noor','C','Noor',100,50,now());
 INSERT INTO "ProductVariant"(id,"productId",sku,label,colour,"updatedAt") VALUES('v','p','KC','Red','Red',now());
 INSERT INTO "Inventory"(id,"productId","variantId",quantity,reserved,"updatedAt") VALUES ('i','p','v',4,1,now())`);
    const app = express();
    app.use(express.json());
    app.use(maintenance);app.use("/newsletter",newsletterRoutes);
    app.use("/shop", shop);
    app.use("/auth", auth);
    app.use("/orders", orders);
    app.use("/enquiries",publicEnquiries);
    app.use("/cart", cart);
    app.use("/wishlist", wishlist);
    app.use("/reviews", reviews);
    app.use("/admin", adminRoutes);
    app.use("/website-media", mediaRoutes);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    let token = "";
    async function call(
      path,
      body,
      status = 200,
      method = body ? "POST" : "GET",
    ) {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + path,
        {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? "Bearer " + token : "",
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      );
      const content = await res.text();
      assert.equal(
        res.status,
        status,
        method +
          " " +
          path +
          " " +
          res.status +
          " " +
          (res.ok ? "" : content.slice(0, 180)),
      );
      return content ? JSON.parse(content) : null;
    }
    const form = {
      username: "Noor",
      email: "customer@store.test",
      country: "India",
      postalCode: "144514",
      phone: "9123456789",
      password: "Noor2026!",
    };
    const admin = {
      ...form,
      email: "owner@store.test",
      phone: "9876543210",
      role: "admin",
      customerId: "TEST-A",
    };
    await User.create(admin);
    await call("/cart", null, 401);
    await t.test(
      "Invalid registrations never create pending accounts",
      async () => {
        for (const bad of [
          { password: "abc" },
          { password: "Aa1" + "🙂".repeat(20) },
          { postalCode: "ABCDE" },
          { username: "  " },
          { username: ["Noor"] },
          { email: "missing-at" },
        ]) {
          await call(
            "/auth/register",
            { ...form, ...bad, email: bad.email || "invalid@store.test" },
            400,
          );
        }
        assert.equal(
          await User.countDocuments({ email: "invalid@store.test" }),
          0,
        );
      },
    );
    await t.test(
      "An email outage allows a retry without duplicating the account",
      async () => {
        offline = true;
        const pending = await call("/auth/register", form, 201);
        assert.equal(pending.emailSent, false);
        assert.equal(pending.requiresVerification, true);
        await call("/auth/resend-verification", { email: form.email }, 503);
        offline = false;
        await call("/auth/resend-verification", { email: form.email });
        assert.equal(await User.countDocuments({ email: form.email }), 1);
      },
    );
    await call("/auth/login", form, 403);
    const code = mail.html.match(/class="otp-code">(\d{6})/)[1];
    await call(
      "/auth/verify-email",
      { email: form.email, code: "000000" },
      400,
    );
    assert.ok(mail.text.includes(code));
    assert.match(mail.html, /Verify your email/);
    const customer = await call("/auth/verify-email", {
      email: form.email,
      code,
    });
    token = customer.token;
    await call("/auth/register", form, 400);
    await call(
      "/auth/register",
      { ...form, email: "new@store.test", phone: "+919123456789" },
      409,
    );
    await call("/admin/business-report", null, 403);
    await call("/website-media/library", null, 403);
    await call("/website-media/library", { action: "publish" }, 403, "PUT");
    await call("/website-media/upload", {}, 403);
    const profile = await call("/auth/profile");
    assert.ok(profile.customerId);
    await call("/auth/profile", { ...profile, addresses: [{}] }, 400, "PUT");
    await t.test("Reject malformed PIN", () =>
      call(
        "/auth/profile",
        { ...profile, postalCode: "ABCDE", addresses: [] },
        400,
        "PUT",
      ),
    );
    await call("/auth/profile", { ...profile, addresses: [] }, 200, "PUT");
    const item = {
      productId: "qa-noor",
      quantity: 1,
      price: 100,
      colour: "Red",
      sku: "KC",
    };
    await t.test(
      "Bad order references do not cause server errors",
      async () => {
        await call(
          "/orders/requests",
          { key: randomUUID(), items: [null] },
          409,
        );
        await call("/orders/not-an-order", null, 400);
      },
    );
    await t.test(
      "The alternate shop route clears the bag, not a product named clear",
      async () => {
        await call("/shop/cart/add", { ...item, price: 0 });
        assert.equal((await call("/shop/cart")).items[0].price, 100);
        await call("/shop/cart/clear", null, 200, "DELETE");
        assert.equal((await call("/cart")).items.length, 0);
      },
    );
    const save = () => call("/wishlist/add", item);
    assert.equal((await save()).items.length, 1);
    assert.equal((await save()).items.length, 1);
    await call("/wishlist/qa-noor", null, 200, "DELETE");
    assert.equal((await call("/wishlist")).items.length, 0);
    for (const bad of [
      { quantity: 0 },
      { quantity: 1.5 },
      { quantity: 4 },
      { colour: "Yellow" },
    ])
      await call("/cart/selection", { items: [{ ...item, ...bad }] }, 409);
    await call("/cart/selection", { items: [item] });
    await call(
      "/cart/quantity",
      { ...item, previous: 1, quantity: 2 },
      200,
      "PATCH",
    );
    await call(
      "/cart/quantity",
      { ...item, previous: 1, quantity: 3 },
      409,
      "PATCH",
    );
    const request = {
      key: randomUUID(),
      items: [{ ...item, quantity: 2 }],
      note: "Gift",
      address: "Pickup",
      consume: true,
    };
    await call(
      "/orders/requests",
      { ...request, items: [{ ...item, price: 1 }] },
      409,
    );
    await t.test(
      "Legacy cart rejects invalid counts and stock conflicts",
      async () => {
        await call("/cart/add", { ...item, quantity: 0 }, 400);
        await call("/cart/add", { ...item, price: 0, quantity: 2 }, 409);
      },
    );
    assert.equal((await call("/cart")).items[0].quantity, 2);
    const pending = await call("/orders/requests", request);
    assert.equal(pending.status, "Pending");
    assert.equal(pending.bagSynced, true);
    assert.equal((await call("/cart")).items.length, 0);
    await call("/cart/selection", { items: [item] });
    assert.equal(
      (await call("/orders/requests", request)).reference,
      pending.reference,
    );
    assert.equal((await call("/cart")).items.length, 1);
    const mine = await call("/orders/my-orders");
    assert.equal(mine.length, 0);
    assert.match(pending.reference,/^ENQ-/);
    assert.equal(pending.orderId,undefined);
    assert.equal((await call("/enquiries/mine"))[0].reference,pending.reference);
    const id = (await Order.findOne({enquiryId:pending.reference})).id;
    token = (await call("/auth/login", admin)).token;
    await t.test(
      "Account order history stays scoped to the current customer",
      async () => {
        await call("/orders/" + id, null, 404);
        await call("/orders/cancel/" + id, { reason: "Test" }, 409, "PUT");
      },
    );
    await t.test(
      "Only saved drafts publish. Stale editors cannot overwrite changes",
      async () => {
        const path = "/website-media/library";
        const current = await call(path);
        const draft = await call(
          path,
          {
            action: "draft",
            key: "login",
            revision: current.revision,
            items: [{ id: "rose" }],
          },
          200,
          "PUT",
        );
        assert.equal((await call("/website-media")).login[0].id, "hero");
        await call(
          path,
          { action: "publish", key: "login", revision: current.revision },
          409,
          "PUT",
        );
        await call(
          path,
          { action: "publish", key: "login", revision: draft.revision },
          200,
          "PUT",
        );
        assert.equal((await call("/website-media")).login[0].id, "rose");
        assert.equal(
          (await call(path)).slots.find((s) => s.key === "login").history
            .length,
          1,
        );
      },
    );
    await t.test(
      "Website uploads require a photo and only unused archived uploads can be destroyed",
      async (t) => {
        const path = "/website-media/library";
        t.mock.method(cloudinary.v2, "config", () => {});
        const keys = [
          "CLOUDINARY_CLOUD_NAME",
          "CLOUDINARY_API_KEY",
          "CLOUDINARY_API_SECRET",
        ];
        const old = { ...process.env };
        for (const k of keys) process.env[k] = "fixture";
        t.after(() => {
          for (const k of keys)
            if (old[k] === undefined) delete process.env[k];
            else process.env[k] = old[k];
        });
        t.mock.method(
          cloudinary.v2.uploader,
          "upload_stream",
          (opts, callback) =>
            new Writable({
              write(buf, enc, done) {
                done();
              },
              final(done) {
                callback(null, {
                  public_id: opts.public_id,
                  secure_url: "https://media.test/photo.png",
                  width: 1,
                  height: 1,
                  bytes: 68,
                });
                done();
              },
            }),
        );
        const destroy = t.mock.method(
          cloudinary.v2.uploader,
          "destroy",
          async () => ({ result: "ok" }),
        );
        const upload = async (bytes) => {
          const data = new FormData();
          data.set(
            "photo",
            new Blob([bytes], { type: "image/png" }),
            "sample.png",
          );
          return fetch(
            "http://127.0.0.1:" +
              server.address().port +
              "/website-media/upload",
            {
              method: "POST",
              headers: { Authorization: "Bearer " + token },
              body: data,
            },
          );
        };
        assert.equal((await upload("not a png")).status, 409);
        const result = await upload(
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQZkAAAAASUVORK5CYII=",
            "base64",
          ),
        );
        assert.equal(result.status, 200);
        let doc = await result.json();
        const added = doc.library.at(-1);
        assert.equal(added.name, "sample.png");
        const edit = async (action, status = 200, params = {}) => {
          const data = await call(
            path,
            {
              revision: doc.revision,
              action,
              id: added.id,
              key: "storyGallery",
              ...params,
            },
            status,
            "PUT",
          );
          if (status === 200) doc = data;
        };
        await edit("draft", 200, { items: [{ id: added.id }, { id: "hero" }] });
        await edit("archive", 409);
        await edit("publish");
        assert.equal((await call("/website-media")).storyGallery.length, 2);
        await edit("archive", 409);
        await edit("draft", 200, { items: [] });
        await edit("publish");
        await edit("delete", 409);
        await edit("archive");
        await edit("restore");
        await edit("archive");
        await edit("delete");
        assert.equal(destroy.mock.calls.length, 1);
        assert.equal(destroy.mock.calls[0].arguments[0], added.publicId);
        assert.ok(!doc.library.some((a) => a.id === added.id));
      },
    );
    const update = (body, status) =>
      call("/admin/orders/" + id, body, status, "PUT");
    const stock = async () =>
      Number(
        (
          await database().query(
            "SELECT quantity FROM \"Inventory\" WHERE id='i'",
          )
        ).rows[0].quantity,
      );
    assert.equal(await stock(), 4);
    await update({ status: "Ordered", revision: 0 },409);
    assert.equal(await stock(),4);
    const approved = await update({status:"Ordered",revision:0,payment:"25",method:"UPI",received:true});
    assert.match(approved.orderId,/^ORD-/);
    assert.ok(approved.invoiceNumber);
    assert.equal(await stock(), 2);
    await update({ status: "Ordered", revision: 0 }, 409);
    await update({ status: "Delivered", revision: 1 }, 409);
    await update({
      status: "Processing",
      revision: 1,
      payment: "50.25",
      method: "Cash",
      received: true,
    });
    const report = await call("/admin/business-report?preset=ten");
    assert.equal(report.website.sales[0].profit, 10000);
    assert.equal(report.website.balances[0].due, 12475);
    await call(
      "/admin/orders/" + id + "/cost",
      { revision: 2, costPaise: 123 },
      409,
      "PUT",
    );
    await update({
      status: "Delivered",
      revision: 2,
      payment: "124.75",
      method: "UPI",
      received: true,
    });
    token = customer.token;
    const order = await call("/orders/" + id);
    assert.equal(order.status, "Delivered");
    assert.equal(order.orderId, approved.orderId);
    assert.equal(order.invoiceNumber,approved.invoiceNumber);
    const pdf = await fetch("http://127.0.0.1:"+server.address().port+"/orders/invoice/"+approved.orderId,
      {headers:{Authorization:"Bearer "+token}});
    assert.equal(pdf.status,200);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),"%PDF");
    assert.equal(order.paidPaise, 20000);
    assert.equal(order.merchandiseCostPaise, undefined);
    assert.equal(order.payments[0].actor, undefined);
    await call(
      "/orders/cancel/" + id,
      { reason: "Already delivered" },
      409,
      "PUT",
    );
    const review = { productId: item.productId, rating: 5, body: "Lovely fit" };
    await call("/reviews", { ...review, rating: 0 }, 400);
    await call("/reviews", review, 201);
    assert.equal((await call("/reviews?productId=qa-noor")).total, 0);
    assert.equal((await call("/auth/profile")).adminId, null);
    const adminToken = (await call("/auth/login", admin)).token;
    token = adminToken;
    assert.equal((await call("/auth/profile")).adminId, "KC-ADM-1");
    const row = (
      await call("/reviews/admin?status=pending&search=Noor&rating=5")
    ).items[0];
    assert.equal(row.verified, true);
    await call(
      "/reviews/admin/" + row._id,
      { revision: row.revision, status: "published", reply: "Thank you" },
      200,
      "PATCH",
    );
    token = "";
    const published = await call("/reviews?productId=qa-noor");
    assert.equal(published.items[0].author, "Noor");
    assert.equal(published.items[0].reply, "Thank you");
    token = customer.token;
    assert.equal(await stock(), 2);
    const extra = await call("/orders/requests", {
      ...request,
      key: randomUUID(),
      items: [item],
    });
    const extraId = (await Order.findOne({enquiryId:extra.reference})).id;
    token = adminToken;
    await call("/admin/orders/" + extraId, { revision: 0, status: "Consulting", plan: ["stock"] }, 200, "PUT");
    assert.equal(await stock(), 2);
    token = customer.token;
    await call("/orders/cancel/" + extraId, { reason: " " }, 400, "PUT");
    await call(
      "/orders/cancel/" + extraId,
      { reason: "Change size" },
      200,
      "PUT",
    );
    assert.equal(await stock(), 2);
    await call("/orders/cancel/" + extraId, { reason: "Retry" }, 409, "PUT");
    const cancelled = await Order.findById(extraId).select("+consultationPlan").lean();
    assert.equal(cancelled.consultationPlan, undefined);
    assert.equal(cancelled.consulting, false);
    assert.equal(await stock(), 2);
    await call("/orders/" + extraId, null, 200, "DELETE");
    assert.equal((await call("/orders/my-orders")).length, 1);
    const pendingPiece = async () => {
      token = customer.token;
      const { reference } = await call("/orders/requests", {
        ...request,
        key: randomUUID(),
        items: [item],
        consume: false,
      });
      return (await Order.findOne({ enquiryId: reference })).id;
    };
    await t.test(
      "Two approvals compete for one unreserved unit; paid orders cannot be cancelled without settlement",
      async () => {
        const ids = [await pendingPiece(), await pendingPiece()];
        const results = await Promise.all(
          ids.map(async (id) => {
            const res = await fetch(
              "http://127.0.0.1:" +
                server.address().port +
                "/admin/orders/" +
                id,
              {
                method: "PUT",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: "Bearer " + adminToken,
                },
                body: JSON.stringify({ status: "Ordered", revision: 0, payment:"10",method:"Cash",received:true }),
              },
            );
            await res.text();
            return res.status;
          }),
        );
        assert.deepEqual([...results].sort(), [200, 409]);
        assert.equal(await stock(), 1);
        const loser = await Order.findById(ids[results.indexOf(409)]).select(
          "+stockTask",
        );
        assert.equal(loser.status, "Pending");
        assert.equal(loser.stockTask, undefined);
        token = adminToken;
        const winner = "/admin/orders/" + ids[results.indexOf(200)];
        const cancel = {
          status: "Cancelled",
          revision: 1,
          reason: "No longer required",
        };
        assert.equal(loser.orderId,undefined);
        assert.equal(loser.invoiceNumber,undefined);
        await call(winner, cancel, 409, "PUT");
        assert.equal(await stock(), 1);
        // Simulate an old unpaid order to verify the pre-existing return path.
        await Order.updateOne({_id:ids[results.indexOf(200)]}, {
          $set:{paidPaise:0,payments:[]}, $unset:{invoice:1,invoiceNumber:1}
        });
        await call(winner, cancel, 200, "PUT");
        await call(winner, cancel, 409, "PUT");
        assert.equal(await stock(), 2);
      },
    );
    await t.test(
      "Recovery after SQL commit publishes the order and its payment once",
      async (t) => {
        const id = await pendingPiece();
        token = adminToken;
        const save = t.mock.method(Order, "findOneAndUpdate", () => {
          throw Error("Simulated interruption");
        });
        const approval = {
          status: "Ordered",
          revision: 0,
          payment: "10",
          received: true,
          method: "Cash",
        };
        await call("/admin/orders/" + id, approval, 503, "PUT");
        save.mock.restore();
        assert.equal(await stock(), 1);
        assert.equal((await Order.findById(id)).status, "Pending");
        token = customer.token;
        await call("/orders/cancel/" + id, { reason: "Race" }, 409, "PUT");
        await recoverStockChanges();
        await recoverStockChanges();
        const saved = await Order.findById(id).select("+stockTask");
        assert.equal(saved.stockTask, undefined);
        assert.equal(saved.status, "Ordered");
        assert.equal(saved.paidPaise, 1000);
        assert.equal(saved.payments.length, 1);
        assert.equal(await stock(), 1);
      },
    );
    await t.test("Unavailable stock enquiry can be consulted and invoiced for manufacturing without deducting stock", async () => {
      token = customer.token;
      const pending = await call("/orders/requests",{key:randomUUID(),items:[item],unavailable:true});
      assert.match(pending.reference,/^ENQ-/);
      assert.equal(pending.orderId,undefined);
      const row=(await call("/enquiries/mine")).find(r=>r.reference===pending.reference);
      assert.equal(row.kind,"unavailable");
      const path="/admin/orders/"+row.requestId;
      token=adminToken;
      await call(path,{status:"Consulting",revision:0},200,"PUT");
      const body={status:"Ordered",revision:1,payment:"5",received:true,method:"Cash"};
      await call(path,body,409,"PUT");
      const issued=await call(path,{...body,manufacture:true},200,"PUT");
      assert.match(issued.orderId,/^ORD-/);
      assert.ok(issued.invoiceNumber);
      assert.equal(issued.madeToOrder,true);
      const readCost=async()=> (await call("/admin/business-report?preset=ten")).website.sales.find(s=>s.number===issued.orderId);
      assert.equal((await readCost()).estimatedCost,5000);
      await call("/admin/products/qa-noor",{cost:"30000"},200,"PUT");
      assert.equal((await readCost()).estimatedCost,3000000);
      assert.equal((await readCost()).profit,10000-3000000);
      await call("/admin/products/qa-noor",{cost:"50",attributes:JSON.stringify({category:"Kurti"})},200,"PUT");
      assert.equal((await readCost()).profit,5000);
      assert.equal(await stock(),1);
      await call(path,{...body,manufacture:true},409,"PUT");
      token=customer.token;
      assert.ok((await call("/orders/my-orders")).some(o=>o.orderId===issued.orderId));
    });
    await t.test("Split enquiry rechecks POS stock and records a single advance before the invoice",async()=>{
      token=customer.token;
      const adjust=n=>database().query('UPDATE "Inventory" SET quantity=$1 WHERE id=\'i\'',[n]);
      await adjust(3);
      const enq=await call("/orders/requests",{key:randomUUID(),items:[item,item]});
      await adjust(2);
      token=adminToken;
      const current=(await call("/admin/orders")).find(r=>r.enquiryId===enq.reference);
      assert.deepEqual(current.items.map(i=>i.available),[true,false]);
      const path="/admin/orders/"+current._id;
      await call(path,{revision:0,status:"Consulting",plan:["make"]},409,"PUT");
      const consulted=await call(path,{revision:0,status:"Consulting",plan:["stock","later"],neededBy:"2030-02-02",deliveryText:"Pickup"},200,"PUT");
      assert.equal(consulted.deliveryText,"Pickup");
      assert.equal(consulted.unavailable,true);
      assert.deepEqual(consulted.items.map(i=>i.available),[true,false]);
      const refresh=async()=> (await call("/admin/orders")).find(r=>r.enquiryId===enq.reference);
      assert.deepEqual((await refresh()).consultationPlan,["stock","later"]);
      assert.equal(await stock(),2);
      const payment={revision:1,status:"Payment received",received:true,payment:"25",method:"UPI"};
      await call(path,{...payment,plan:["stock","stock"]},409,"PUT");
      await call(path,{...payment,payment:"101"},409,"PUT");
      const paid=await call(path,payment,200,"PUT");
      assert.equal(paid.orderId,undefined);
      assert.equal(paid.invoiceNumber,undefined);
      assert.equal(paid.paymentRecorded,true);
      assert.equal((await refresh()).consultationPlan,undefined);
      const interim=await call("/admin/business-report?preset=ten");
      assert.equal(interim.website.receipts.filter(p=>p.number===enq.reference).length,1);
      assert.equal(interim.website.sales.some(s=>s.number===enq.reference),false);
      assert.equal(paid.totalINR,100);
      assert.equal(await stock(),1);
      await call(path,payment,409,"PUT");
      await call(path,{revision:2,status:"Cancelled",reason:"no"},409,"PUT");
      const issued=await call(path,{revision:2,status:"Ordered"},200,"PUT");
      await call(path,{revision:2,status:"Ordered"},409,"PUT");
      assert.equal(issued.payments.length,1);
      const final=await call("/admin/business-report?preset=ten");
      assert.equal(final.website.receipts.filter(p=>p.number===issued.orderId).length,1);
      assert.equal(final.website.sales.filter(s=>s.number===issued.orderId).length,1);
      assert.match(issued.invoiceNumber,/^KC-INV-\d{4,}$/);
      assert.equal(await stock(),1);
      const invoices=await call("/admin/pos/invoices");
      assert.equal(invoices.filter(i=>i.orderId===issued.orderId).length,1);
      assert.equal(invoices.find(i=>i.orderId===issued.orderId).due,7500);
      const link="/admin/pos/sales/order:"+issued.orderId+"/link";
      await call(link,{phone:"919876543210"},409);
      assert.equal((await call(link,{phone:"91"+form.phone})).number,issued.invoiceNumber);
      const data=await call("/admin/pos/activity");
      assert.ok(data.invoices.length>0);
      token=customer.token;
      assert.ok((await call("/enquiries/activity")).orders.length);
      const left=(await call("/enquiries/mine")).filter(i=>i.parentEnquiry===enq.reference);
      assert.equal(left.length,1);
      assert.equal(left[0].quote,10000);
    });
    await t.test("One invoice can include stock and made-to-order pieces without consuming missing stock",async()=>{
      token=customer.token;
      const adjust=n=>database().query('UPDATE "Inventory" SET quantity=$1 WHERE id=\'i\'',[n]);
      await adjust(3);
      const enq=await call("/orders/requests",{key:randomUUID(),items:[item,item]});
      const row=(await call("/enquiries/mine")).find(r=>r.reference===enq.reference);
      const path="/admin/orders/"+row.requestId;
      await adjust(2);
      token=adminToken;
      await call(path,{revision:0,status:"Consulting",plan:["stock","later"]},200,"PUT");
      await call(path,{revision:1,status:"Consulting",plan:["stock","make"]},200,"PUT");
      const paid=await call(path,{revision:2,status:"Payment received",received:true,payment:"200",
        method:"Cash"},200,"PUT");
      assert.equal(paid.invoiceNumber,undefined);
      assert.equal(await stock(),1);
      const issued=await call(path,{revision:3,status:"Ordered"},200,"PUT");
      assert.deepEqual(issued.items.map(i=>i.fulfilment),["stock","make"]);
      assert.equal(issued.totalINR,200);
      assert.equal(await stock(),1);
      const register=await call("/admin/pos/invoices");
      assert.equal(register.find(i=>i.orderId===issued.orderId).due,0);
    });
    await t.test("Metres and stitching stay separate in a shared SKU, bag, enquiry and invoice",async()=>{
      token=customer.token;
      await call("/cart/clear",null,200,"DELETE");
      const sewn={...item,quantity:2.35,stitching:true};
      await call("/cart/selection",{items:[{...item,stitching:true}]},409);
      await database().query(`UPDATE "Inventory" SET quantity=4 WHERE id='i'; UPDATE "ProductReference" SET "sellingUnit"='metre'`);
      await Product.collection.updateOne({_id:item.productId},{$set:{collections:["unstitched"],sellingUnit:"metre",unstitchedType:"dupatta"}});
      await call("/cart/selection",{items:[sewn]},409);
      await Product.collection.updateOne({_id:item.productId},{$set:{unstitchedType:"fabric"}});
      await call("/cart/selection",{items:[{...sewn,quantity:2.355}]},409);
      await call("/cart/selection",{items:[sewn]});
      await call("/cart/selection",{items:[item]},409);
      const plain={...item,quantity:.65};
      const bag=await call("/cart/selection",{items:[plain]});
      assert.equal(bag.items.length,2);
      await call("/cart/qa-noor?colour=Red&stitching=false",null,200,"DELETE");
      assert.deepEqual((await call("/cart")).items.map(i=>i.stitching),[true]);
      await call("/cart/selection",{items:[plain]});
      const enq=await call("/orders/requests",{key:randomUUID(),items:[sewn],consume:true});
      assert.equal(enq.totalINR,235);
      assert.deepEqual((await call("/cart")).items.map(i=>i.quantity),[.65]);
      const enquiry=(await call("/enquiries/mine")).find(i=>i.reference===enq.reference);
      assert.match(enquiry.garment,/2.35 m.*Stitching/);
      const [piece]=enquiry.pieces;
      assert.equal(piece.quantity,2.35);
      assert.equal(piece.sellingUnit,"metre");
      assert.equal(piece.stitching,true);
      assert.ok(Object.keys(piece).every(key=>["title","colour","size","quantity","sellingUnit","stitching"].includes(key)));
      token=adminToken;
      const order=(await call("/admin/orders")).find(r=>r.enquiryId===enq.reference);
      assert.equal(order.items[0].stitching,true);
      const path="/admin/orders/"+order._id;
      await call(path,{revision:0,status:"Payment received",received:true,payment:"235",method:"Cash",plan:["stock"]},200,"PUT");
      const issued=await call(path,{revision:1,status:"Ordered"},200,"PUT");
      assert.equal(await stock(),1.65);
      const stored=await Order.findById(issued._id).select("+invoice +merchandiseCostPaise").lean();
      assert.equal(stored.merchandiseCostPaise,11750);
      assert.equal(stored.invoice.lines[0].net,23500);
      assert.match(stored.invoice.lines[0].option,/Stitching/);
    });
    token = customer.token;
    await call("/auth/forgot-password", { email: form.email });
    assert.match(mail.html, /Reset your password/);
    const reset = mail.text.match(/code is (\d{6})/)[1];
    assert.ok(mail.html.includes(reset));
    await call("/auth/reset-password", {
      email: form.email,
      password: "Changed123",
      code: reset,
    });
    await call("/auth/profile", null, 401);
    await call("/auth/login", form, 401);
    await call("/auth/login", { ...form, password: "Changed123" });
    await t.test("Verified newsletter consent, private preview, audience suppression and idempotent dispatch",async()=>{
      token=(await call("/auth/login",{...form,password:"Changed123"})).token;
      await call("/newsletter/admin",null,403);
      await call("/newsletter/subscribe",{},400);
      await call("/newsletter/subscribe",{consent:true,signup:true,email:"other@example.org"});
      await call("/newsletter/subscribe",{consent:true});
      await call("/admin/test-reset/preview",{},403);
      token=adminToken;
      const list=await call("/newsletter/admin");
      assert.equal(list.subscribers.length,1);
      assert.equal(list.subscribers[0].email,form.email);
      const id=list.subscribers[0]._id;
      const draft={id:randomUUID(),recipients:[id,id],subject:"Winter",title:"Noor",message:"An edit <script>",path:"/bridals",cta:"Discover",template:"collection"};
      for(const d of list.designs){
        const preview=await call("/newsletter/preview",{...draft,template:d.key});
        assert.match(preview.html,/&lt;script&gt;/);
        assert.match(preview.html,/Unsubscribe/);
      }
      await call("/newsletter/preview",{...draft,path:"//example.com"},400);
      await call("/newsletter/preview",{...draft,image:"https://example.com/test.jpg"},400);
      assert.match((await call("/newsletter/preview",{...draft,image:"https://res.cloudinary.com/demo/image/upload/qa.jpg"})).html,/qa.jpg/);
      await call("/newsletter/send",draft);
      await call("/newsletter/send",draft);
      async function finished(field){
        for(let i=0;i<50;i++){
          const c=(await call("/newsletter/admin")).campaigns[0];
          if(c[field]===1)return c;
          await new Promise(r=>setTimeout(r,20));
        }
        assert.fail("Missing "+field);
      }
      assert.equal((await finished("sent")).total,1);
      assert.equal(mail.to,form.email);
      assert.equal(mail.subject,"Winter");
      const unsubscribe=mail.text.split("/unsubscribe#")[1];
      offline=true;
      await call("/newsletter/send",{...draft,id:randomUUID()});
      await finished("failed");
      offline=false;
      token="";
      await call("/newsletter/leave",{token:unsubscribe});
      token=adminToken;
      await call("/newsletter/send",{...draft,id:randomUUID()},409);
      assert.equal((await call("/newsletter/admin")).subscribers[0].active,false);
      token=(await call("/auth/login",{...form,password:"Changed123"})).token;
      await call("/newsletter/subscribe",{consent:true});
      await call("/newsletter/leave",{token:unsubscribe},410);
      await call("/newsletter/unsubscribe",{});
      token=adminToken;
      assert.equal((await call("/newsletter/admin")).subscribers[0].active,false);
    });
    await t.test("Reset requires preview and code, protects admins, settings and newsletter choices",async()=>{
      assert.equal(mongoose.connection.name,ns);
      assert.equal((await database().query('select current_schema() as name')).rows[0].name,ns);
      token=adminToken;
      delete process.env.KC_RESET_CODE;
      const path="/admin/test-reset/";
      await call(path+"preview",{},403);
      const code=process.env.KC_RESET_CODE=randomUUID();
      await User.create({...admin,email:"other-admin@store.test",customerId:"KC-10002",phone:"9912345678"});
      await mongoose.connection.db.collection("websiteMedia").insertOne({title:"Keep"});
      const productBefore=await Product.collection.find({}).sort({_id:1}).toArray();
      const skuBefore=(await database().query('SELECT * FROM "ProductVariant" ORDER BY id')).rows;
      const inventoryBefore=(await database().query('SELECT * FROM "Inventory" ORDER BY id')).rows;
      const referencesBefore=(await database().query('SELECT * FROM "ProductReference" ORDER BY id')).rows;
      const sequences=mongoose.connection.db.collection("sequences");
      await sequences.updateOne({_id:"product-KC-BR-"},{ $set:{value:7} },{upsert:true});
      const preview=await call(path+"preview",{});
      assert.equal(preview.options.scope,"keep-products");
      assert.ok(preview.counts["Mongo orders"]>0);
      assert.ok(preview.retained["Mongo Products"]>0);
      assert.equal(preview.counts["Mongo Products"],undefined);
      assert.equal(preview.counts["PG Inventory"],undefined);
      const body={nonce:preview.nonce,code,phrase:preview.phrase};
      await call(path+"apply",{...body,phrase:"DELETE ALL TEST DATA"},403);
      await call(path+"apply",{...body,code:"wrong"},403);
      await Order.collection.insertOne({status:"Pending"});
      await call(path+"apply",body,409);
      assert.ok(await Product.countDocuments());
      body.nonce=(await call(path+"preview",{})).nonce;
      await call(path+"apply",body);
      const after=await call(path+"preview",{});
      assert.ok(Object.values(after.counts).every(v=>v===0));
      assert.deepEqual(await Product.collection.find({}).sort({_id:1}).toArray(),productBefore);
      assert.deepEqual((await database().query('SELECT * FROM "ProductVariant" ORDER BY id')).rows,skuBefore);
      assert.deepEqual((await database().query('SELECT * FROM "Inventory" ORDER BY id')).rows,inventoryBefore);
      assert.deepEqual((await database().query('SELECT * FROM "ProductReference" ORDER BY id')).rows,referencesBefore);
      assert.equal((await sequences.findOne({_id:"product-KC-BR-"})).value,7);
      assert.equal((await sequences.findOne({_id:"invoice-global"})).value,0);
      assert.equal((await database().query(`SELECT COUNT(*)::int n FROM "StockMovement" WHERE type IN ('sale','return') AND "referenceId" IS NOT NULL`)).rows[0].n,0);
      const full=await call(path+"preview",{scope:"all"});
      assert.equal(full.phrase,"DELETE ALL TEST DATA");
      assert.ok(full.counts["Mongo Products"]>0);
      assert.ok(full.counts["PG Inventory"]>0);
      await call(path+"apply",{nonce:full.nonce,code,phrase:full.phrase});
      assert.equal(await Product.countDocuments(),0);
      assert.equal((await sequences.findOne({_id:"product-KC-BR-"})).value,0);
      assert.equal(after.admins,2);
      assert.equal((await call("/auth/profile")).adminId, "KC-ADM-1");
      assert.equal(after.next,"KC-10003");
      assert.equal((await database().query(`SELECT nextval('"KcPosInvoice"') n`)).rows[0].n,"1");
      assert.ok(await mongoose.connection.db.collection("websiteMedia").findOne({title:"Keep"}));
      assert.equal((await call("/newsletter/admin")).subscribers[0].active,false);
    });
  },
);
