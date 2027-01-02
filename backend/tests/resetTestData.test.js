import test from "node:test";
import assert from "node:assert/strict";
import { checkTarget, lastCustomer, main, plan, reset, resetOptions, resetPhrase, parseResetArgs } from "../scripts/resetTestData.js";

test("only local SQL and the development catalogue are eligible", () => {
  const check = (
    host = "localhost",
    databaseName = "KhansCouture_dev",
    env = {},
  ) => checkTarget(env, { host }, { databaseName });
  check();
  check("127.0.0.1");
  assert.throws(() => check("remote.example"), /local/);
  assert.throws(() => check("localhost", "KhansCouture"), /Expected MongoDB/);
  assert.throws(
    () => check(undefined, undefined, { NODE_ENV: "production" }),
    /development/,
  );
  assert.throws(
    () => check(undefined, undefined, { ENABLE_DEMO_DATA: "true" }),
    /DEMO/,
  );
});
test("customer numbers resume after the highest retained matching admin", () => {
  assert.equal(lastCustomer(["KC-10001", "KC-WLK", null], "KC-1"), 1);
  assert.equal(
    lastCustomer(["KC-10012", "KC-10001", "POS-999", "KC-10009"], "KC-1"),
    12,
  );
  assert.equal(lastCustomer(["KC-10012", "OWNER-0004"], "OWNER-"), 4);
  assert.equal(lastCustomer([], "KC-1"), 0);
});
test("unexpected arguments cannot start a reset", async () => {
  await assert.rejects(main(["--apply", "--force"]), /Usage/);
});

test("Safe reset is the default; deleting catalogue requires explicit scope and its own phrase", () => {
  assert.deepEqual(parseResetArgs([]), {apply:false,scope:"keep-products"});
  assert.deepEqual(parseResetArgs(["--apply"]), {apply:true,scope:"keep-products"});
  assert.deepEqual(parseResetArgs(["--all","--apply"]), {apply:true,scope:"all"});
  assert.equal(resetPhrase(resetOptions()),"RESET TEST DATA KEEP PRODUCTS");
  assert.equal(resetPhrase(resetOptions({scope:"all"})),"DELETE ALL TEST DATA");
  assert.throws(()=>resetOptions({scope:"restore-anything"}),/Invalid reset scope/);
});

// Simulate both databases without touching an actual catalogue. Exercise the
// complete plan/apply/verification code, including the SQL deletion allowlist.
function fixture({pending=false}={}) {
  const inventory={id:"inv",sku:"KC-BR-0001",quantity:"8.000",reserved:"1.000",net:"-2.000"};
  const admin={_id:"admin",role:"admin",customerId:"KC-10001"};
  const customer={_id:"customer",role:"customer",customerId:"KC-10002"};
  const pgCustomer={id:"pg-admin",customerId:admin.customerId,mongoUserId:admin._id};
  const sqlCounts={Inventory:1,ProductReference:1,ProductVariant:1,Sale:1,Invoice:1,SaleItem:1,Payment:1,StockMovement:1,Customer:1};
  let linked=1;
  const mongo={
    users:[admin,customer],orders:[{_id:"web-order",...(pending?{stockTask:{id:"recover"}}:{})}],
    Products:[{_id:"product",title:"Real outfit",price:20000}],
    productintakes:[{_id:"draft"}],signatures:[{_id:"signature"}],reviews:[{_id:"review"}],
  };
  const counters=new Map([["product-KC-BR-",7],["invoice-global",25]]);
  const writes=[],deleted=[], corrections=[];
  const session={startTransaction(){},inTransaction(){return true},async commitTransaction(){},async abortTransaction(){},async endSession(){}};
  const client={startSession:()=>session};
  const db={
    collection(name) {
      return {
        find(filter) {return {sort:()=>({toArray:async()=>name==="sequences"?
          [...counters.entries()].filter(([key])=>filter._id.test(key)).map(([_id,value])=>({_id,value})):
          [...(mongo[name]||[])]})};},
        countDocuments:async filter=>name==="users"?(mongo.users.length-1):(mongo[name]||[]).length,
        deleteMany:async filter=>{
          deleted.push(name);
          const n=name==="users"?mongo.users.length-1:(mongo[name]||[]).length;
          mongo[name]=name==="users"?[admin]:[];
          return {deletedCount:n};
        },
        updateOne:async ({_id},{$set:{value}})=>{counters.set(_id,value);},
        findOne:async ({_id})=>({value:counters.get(_id)}),
      };
    }
  };
  const pg={
    async query(sql,args=[]) {
      writes.push(sql);
      if(sql.startsWith('SELECT id,"customerId"'))return {rows:[pgCustomer,...(sqlCounts.Customer?[{id:"pg-customer",customerId:customer.customerId,mongoUserId:customer._id}]:[])]};
      if(sql.startsWith("SELECT i.id,"))return {rows:linked?[{...inventory}]:[]};
      const count=sql.match(/^SELECT COUNT\(\*\)::int AS n FROM "([^"]+)"/);
      if(count)return {rows:[{n:count[1]==="StockMovement" && sql.includes(" WHERE ")?linked:sqlCounts[count[1]]||0}]};
      const del=sql.match(/^DELETE FROM "([^"]+)"/);
      if(del){
        const table=del[1];
        const n=table==="StockMovement"&&sql.includes(" WHERE ")?linked:sqlCounts[table]||0;
        if(table==="StockMovement")linked=0;
        sqlCounts[table]=0;
        return {rowCount:n};
      }
      if(sql.startsWith('INSERT INTO "StockMovement"')){corrections.push(args);return {rowCount:1};}
      if(sql.startsWith("SELECT quantity::text"))return {rows:[inventory]};
      if(sql.includes('FROM "PurchaseItem"'))return {rowCount:0};
      if(sql.startsWith('UPDATE "Inventory"'))throw Error("Inventory must not change!");
      if(/^(BEGIN|LOCK TABLE|ALTER SEQUENCE|COMMIT|ROLLBACK)/.test(sql))return {rowCount:0};
      throw Error("Unhandled mock query "+sql);
    }
  };
  return {pg,db,client,names:new Set([...Object.keys(mongo),"sequences"]),mongo,counters,writes,deleted,corrections,inventory};
}

test("Product-preserving reset deletes trading records but retains the full catalogue, stock, costs and product counter", async()=>{
  const f=fixture();
  const preview=await plan(f.pg,f.db,undefined,f.names);
  assert.equal(preview.options.scope,"keep-products");
  assert.equal(preview.retained["Mongo Products"],1);
  assert.equal(preview.retained["PG Inventory"],1);
  assert.equal(preview.counts["PG StockMovement"],1);
  assert.equal(preview.counts["Mongo orders"],1);
  assert.equal(preview.stock[0].quantity,"8.000");
  assert.deepEqual(preview.productKeys,[]);
  await reset(f.client,f.pg,f.db,f.names,preview);
  assert.equal(f.mongo.Products[0].price,20000);
  assert.equal(f.mongo.productintakes.length,1);
  assert.equal(f.mongo.signatures.length,1);
  assert.equal(f.mongo.orders.length,0);
  assert.equal(f.mongo.reviews.length,0);
  assert.equal(f.counters.get("product-KC-BR-"),7);
  assert.equal(f.counters.get("invoice-global"),0);
  assert.equal(f.counters.get("customer"),1);
  assert.equal(f.inventory.quantity,"8.000");
  assert.equal(f.inventory.reserved,"1.000");
  assert.equal(f.corrections.length,1);
  assert.deepEqual(f.corrections[0].slice(1),["inv","-2.000"]);
  assert(!f.deleted.some(n=>["Products","productintakes","signatures"].includes(n)));
  assert(!f.writes.some(q=>/^DELETE FROM "(Inventory|ProductReference|ProductVariant)"/.test(q)));
  const after=await plan(f.pg,f.db,undefined,f.names);
  assert(Object.values(after.counts).every(n=>n===0));
});

test("Pending website stock changes prevent a product-preserving reset before any deletion", async()=>{
  const f=fixture({pending:true});
  await assert.rejects(plan(f.pg,f.db,undefined,f.names),/Pending website stock recovery/);
  assert.equal(f.deleted.length,0);
  assert(!f.writes.some(q=>q.startsWith("DELETE")));
});

test("Full reset remains available only as explicit option", async()=>{
  const f=fixture();
  const preview=await plan(f.pg,f.db,undefined,f.names,{scope:"all"});
  assert.equal(preview.counts["Mongo Products"],1);
  assert.equal(preview.counts["PG Inventory"],1);
  assert.deepEqual(preview.productKeys,["product-KC-BR-"]);
  assert.equal(preview.retained["Mongo Products"],undefined);
});
