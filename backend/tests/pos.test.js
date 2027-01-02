import {salesRegister} from "../services/salesRegister.js";
import { invoiceAction } from "../services/invoiceActions.js";
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { confirmSale } from "../services/pos.js";
import Sequence from "../models/Sequence.js";

const url = process.env.KC_TEST_DATABASE_URL;
test(
  "POS atomic stock, payment, snapshot, replay and concurrency",
  { skip: !url },
  async (t) => {
    // This integration fixture isolates PostgreSQL; simulate the shared Mongo allocator.
    let invoiceSequence = 0;
    t.mock.method(Sequence, "findByIdAndUpdate", async key => {
      assert.equal(key, "invoice-global");
      return {value: ++invoiceSequence};
    });
    const schema = "pos_" + randomUUID().replaceAll("-", "");
    const pool = new pg.Pool({
      connectionString: url,
      options: "-c search_path=" + schema,
    });
    const query = (...args) => pool.query(...args);
    try {
      await query("CREATE SCHEMA " + schema);
      for (const name of ["20261223_kc_v2_initial", "20261226_pos_sales"]) {
        const sql = await readFile(
          new URL(
            "../prisma/migrations/" + name + "/migration.sql",
            import.meta.url,
          ),
          "utf8",
        );
        await query(sql.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""));
      }
      await query(`INSERT INTO "ProductReference"(id,"sourceType","sourceId","productCode",title,"sellingPriceInr","costPriceInr","updatedAt") VALUES('p','products','x','C','Noor',100,50,now());
   INSERT INTO "ProductVariant"(id,"productId",sku,label,colour,"updatedAt") VALUES('v','p','KC','Red','Red',now());
   INSERT INTO "Inventory"(id,"productId","variantId",quantity,reserved,"updatedAt") VALUES ('i','p','v',4,1,now())`);
      const product = {
        _id: "x",
        title: "Noor",
        price: 100,
        status: "published",
      };
      const lookup = {
        addCustomer:async(db,name,phone)=>(await db.query('INSERT INTO "Customer"(id,"customerId",name,phone,"updatedAt") VALUES($1,$2,$3,$4,now()) RETURNING *',[randomUUID(),"test-id",name,phone])).rows[0],
        products: async () => [product],
        user: async () => ({
          username: "Meher",
          phone: "1234567890",
          role: "customer",
        }),
      };
      const body = {
        key: randomUUID(),
        customer: "new",
        name: "Test",
        phone: "9999999999",
        notes: "",
        extra: "",
        stitching: "20",
        tax: "5",
        discount: "5",
        payments: { Cash: "20", Card: "50", UPI: "30" },
        total: 21525,
        lines: [
          {
            id: "i",
            sku: "KC",
            option: "Red",
            name: "Noor",
            price: 100,
            qty: 2,
            discount: "10",
          },
        ],
      };
      const sell = (data) => confirmSale(pool, data, "admin", lookup);
      const stock = async () =>
        Number(
          (await query('SELECT quantity FROM "Inventory"')).rows[0].quantity,
        );
      await assert.rejects(sell({ ...body, total: 1 }), /total/);
      await assert.rejects(
        sell({ ...body, lines: [...body.lines, ...body.lines] }),
        /duplicate/,
      );
      product.status = "draft";
      await assert.rejects(sell(body), /unavailable/);
      product.status = "published";
      await query(`ALTER TABLE "Invoice" ADD CONSTRAINT failtest CHECK(false)`);
      await assert.rejects(sell(body), /failtest/);
      assert.equal(await stock(), 4);
      for (const table of [
        "Sale",
        "Customer",
        "Payment",
        "SaleItem",
        "StockMovement",
      ])
        assert.equal(
          (await query('SELECT * FROM "' + table + '"')).rowCount,
          0,
        );
      await query('ALTER TABLE "Invoice" DROP CONSTRAINT failtest');
      const configure=methods=>query(`INSERT INTO "BusinessSettings"(id,"settingsJson","updatedAt") VALUES('kc-business-v2',$1,now()) ON CONFLICT(id) DO UPDATE SET "settingsJson"=EXCLUDED."settingsJson"`,[{values:{methods,name:"KC",address:"Punjab",terms:"Retain invoice",cad:61,usd:85}}]);
      await configure(["Cash"]);
      await assert.rejects(sell(body), /disabled/);
      assert.equal(await stock(),4);
      await configure(["Cash","UPI","Card"]);
      const [a, b] = await Promise.all([sell(body), sell(body)]);
      assert.equal(a.shop.terms,"Retain invoice");
      assert.match(a.number,/^KC-INV-\d{4,}$/);
      assert.deepEqual(a, b);
      assert.equal(a.due, 11525);
      const register = options=>salesRegister(pool,options);
      const partial = await register({q:a.number,payment:"partial",method:"split"});
      assert.equal(partial.summary.count,1);
      assert.equal(partial.summary.outstanding,11525);
      assert.equal(partial.sales[0].items[0].productId,"x");
      assert.equal((await register({q:a.id})).sales[0].number,a.number);
      assert.equal((await register({q:"99999 99999",kind:"registered"})).summary.count,1);
      assert.equal(await stock(), 2);
      assert.equal((await query('SELECT * FROM "Payment"')).rowCount, 3);
      await assert.rejects(sell({ ...body, notes: "different" }), /already/);
      await assert.rejects(sell({ ...body, key: randomUUID() }), /available/);
      const single = () =>
        sell({
          ...body,
          key: randomUUID(),
          customer: "a".repeat(24),
          total: 11025,
          lines: [{ ...body.lines[0], qty: 1 }],
        });
      const race = await Promise.allSettled([single(), single()]);
      assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(await stock(), 1);
      assert.equal(
        Number(
          (await query('SELECT sum(quantity) n FROM "StockMovement"')).rows[0]
            .n,
        ),
        -3,
      );
      assert.equal((await query('SELECT * FROM "Invoice"')).rowCount, 2);
      const act = (input, preview = false) =>
        invoiceAction(pool, a.id, input, "admin", lookup, preview);
      const pay = {
        type: "payment",
        amount: "15.25",
        method: "UPI",
        key: randomUUID(),
        version: 0,
        reference: "receipt-1",
      };
      await assert.rejects(act({ ...pay, amount: "115.26" }), /outstanding/);
      const results = await Promise.all([act(pay), act(pay)]);
      assert.equal(results[0].due, 10000);
      assert.deepEqual(results[0], results[1]);
      await assert.rejects(act({ ...pay, amount: "16" }), /already/);
      const collect = () =>
        act({
          ...pay,
          version: 1,
          amount: "100",
          key: randomUUID(),
          method: "Card",
        });
      const concurrent = await Promise.allSettled([collect(), collect()]);
      assert.equal(
        concurrent.filter((r) => r.status === "fulfilled").length,
        1,
      );
      assert.equal(await stock(), 1);
      assert.equal((await query('SELECT * FROM "StockMovement"')).rowCount, 2);
      await assert.rejects(
        act({ ...pay, version: 2, key: randomUUID() }),
        /outstanding/,
      );
      const ret = {
        key: randomUUID(),
        type: "return",
        line: "item:0",
        qty: 1,
        restock: true,
        reason: "Fit",
        method: "Cash",
        version: 2,
        reference: "",
      };
      const details = await act(ret, true);
      assert.equal(await stock(), 1);
      assert.equal(details.credit, details.refund);
      const returned = await act({ ...ret, token: details.token });
      assert.equal(returned.due, 0);
      assert.equal((await register({state:"refunded",payment:"paid"})).summary.refunds,details.refund);
      assert.equal(await stock(), 2);
      await assert.rejects(
        act({ ...ret, version: 3, qty: 2, key: randomUUID() }, true),
        /eligible/,
      );
      await query(`INSERT INTO "ProductVariant"(id,"productId",sku,label,colour,"updatedAt") VALUES('v2','p','KC-B','Blue','Blue',now());
      INSERT INTO "Inventory"(id,"productId","variantId",quantity,reserved,"updatedAt") VALUES ('i2','p','v2',2,1,now())`);
      const exchange = {
        ...ret,
        key: randomUUID(),
        type: "exchange",
        version: 3,
        restock: false,
        sku: "KC-B",
      };
      const terms = await act(exchange, true);
      await assert.rejects(act({ ...exchange, token: "old" }), /Terms changed/);
      const swapped = await act({ ...exchange, token: terms.token });
      assert.equal(swapped.due, terms.due);
      const exchanged=await register({q:"KC-B",state:"exchanged"});
      assert.equal(exchanged.summary.count,1);
      assert.equal(exchanged.sales[0].profit,5000);
      assert.equal(swapped.activity.at(-1).costSnapshotPaise, 5000);
      assert.equal(terms.replacement.costSnapshotPaise, undefined);
      assert.equal(
        swapped.total,
        21525 - terms.credit - details.credit + 10500,
      );
      const levels = await query(
        'SELECT quantity::int AS qty FROM "Inventory" ORDER BY id',
      );
      assert.deepEqual(
        levels.rows.map((r) => r.qty),
        [2, 1],
      );
      await query(`UPDATE "ProductReference" SET "sellingUnit"='metre';UPDATE "Inventory" SET quantity=4 WHERE id='i'`);
      product.sellingUnit="metre";
      const cloth = await sell({...body,key:randomUUID(),customer:"walk",discount:"",stitching:"",tax:"",
        lines:[{...body.lines[0],qty:2.35,discount:""}],payments:{Cash:"235",Card:"",UPI:""},total:23500});
      assert.equal(cloth.lines[0].sellingUnit,"metre");
      const refund={...ret,key:randomUUID(),version:cloth.version||0,qty:.35};
      const preview=await invoiceAction(pool,cloth.id,refund,"admin",lookup,true);
      assert.equal(preview.credit,3500);
      await invoiceAction(pool,cloth.id,{...refund,token:preview.token},"admin",lookup,false);
      assert.equal(Number((await query(`SELECT quantity FROM "Inventory" WHERE id='i'`)).rows[0].quantity),2);
    } finally {
      await query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await pool.end();
    }
  },
);
