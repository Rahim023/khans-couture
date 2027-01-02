import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {recordBulk,validateBulkRequest,BULK_STOCK_LIMIT} from "../services/inventory.js";

const products = [
  {_id:"p1", title:"Kurta",status:"published"},
  {_id:"p2", title:"Fabric",status:"published",sellingUnit:"metre"},
];
const item = (id,productId,expected,quantity) => ({id,productId,expected,quantity,requestId:randomUUID()});
const request = (items,type="purchase") => ({type,reason:"Workshop count",items});

// Model the PostgreSQL transaction boundary and duplicate ledger primary key;
// real PostgreSQL coverage is also in inventory.test.js when a test DB is configured.
function fakeDb() {
  const rows = new Map([["a",{productId:"p1",quantity:5,reserved:2}],["b",{productId:"p2",quantity:4.5,reserved:1.25}]]);
  const ledger = new Map(), commands = [];
  let snapshot;
  const client = {
    async query(sql,args=[]) {
      commands.push(sql);
      if(sql==="BEGIN") snapshot={rows:structuredClone(rows),ledger:structuredClone(ledger)};
      else if(sql==="ROLLBACK") {
        rows.clear();for(const entry of snapshot.rows)rows.set(...entry);
        ledger.clear();for(const entry of snapshot.ledger)ledger.set(...entry);
      } else if(sql==="COMMIT") {}
      else if(sql.startsWith("SELECT i.*")) {
        const row=rows.get(args[0]);
        assert.match(sql,/FOR UPDATE OF i/);
        return {rows:row?.productId===args[1]?[{...row}]:[]};
      } else if(sql.startsWith('UPDATE "Inventory"')) rows.get(args[1]).quantity=args[0];
      else if(sql.startsWith('INSERT INTO "StockMovement"')) {
        if(ledger.has(args[0]))throw Object.assign(Error("duplicate"),{code:"23505"});
        ledger.set(args[0],args);
      } else throw Error("Unexpected SQL "+sql);
    },
    release(){commands.push("RELEASE")},
  };
  return {rows,ledger,commands,connect:async()=>client};
}

test("bulk stock records every SKU with shared reason and signed movement deltas",async()=>{
  const db=fakeDb();
  const body=request([item("b","p2",4.5,1.25),item("a","p1",5,2)],"damage");
  assert.deepEqual(await recordBulk(products,body,"admin",db),[{id:"a",delta:-2},{id:"b",delta:-1.25}]);
  assert.equal(db.rows.get("a").quantity,3);assert.equal(db.rows.get("b").quantity,3.25);
  assert.equal(db.ledger.size,2);
  for(const entry of db.ledger.values()){assert.equal(entry[2],"damage");assert.equal(entry[4],"Workshop count");assert.equal(entry[5],"admin")}
  assert.ok(db.commands.includes("COMMIT"));assert.equal(db.commands.at(-1),"RELEASE");
});
test("stale second SKU rolls back earlier balance and ledger changes",async()=>{
  const db=fakeDb();
  await assert.rejects(recordBulk(products,request([item("a","p1",5,1),item("b","p2",8,1)]),"admin",db),e=>e.status===409&&e.rowId==="b");
  assert.equal(db.rows.get("a").quantity,5);assert.equal(db.rows.get("b").quantity,4.5);assert.equal(db.ledger.size,0);
  assert.ok(db.commands.includes("ROLLBACK"));assert.ok(!db.commands.includes("COMMIT"));
});
test("reserved stock, foreign SKU and replay cannot partially update a batch",async()=>{
  const db=fakeDb();
  await assert.rejects(recordBulk(products,request([item("a","p1",5,1),item("b","p2",4.5,4)],"sale"),"admin",db),/unreserved/);
  await assert.rejects(recordBulk(products,request([item("a","p2",5,1)]),"admin",db),/Unknown stock row/);
  const first=item("a","p1",5,1);
  await recordBulk(products,request([first]),"admin",db);
  await assert.rejects(recordBulk(products,request([{...first,expected:6},item("b","p2",4.5,1)]),"admin",db),/Duplicate/);
  assert.equal(db.rows.get("a").quantity,6);assert.equal(db.rows.get("b").quantity,4.5);assert.equal(db.ledger.size,1);
});
test("bulk rejects duplicates, malformed input, openings and excessive batch size before writes",()=>{
  const line=item("a","p1",5,1);
  for(const body of [null,request([]),request([null]),request([line,line]),request([line],"opening"),request([{...line,id:""}]),
    request(Array.from({length:BULK_STOCK_LIMIT+1},(_,i)=>item(String(i),"p1",5,1))),{...request([line]),reason:" "},request([line,{...line,id:"b"}])])
    assert.throws(()=>validateBulkRequest(body));
});
test("draft sales, archived/demo products and non-whole pieces fail before transaction",async()=>{
  const db=fakeDb(), body=request([item("a","p1",5,1)],"sale");
  for(const status of ["draft","archived"])await assert.rejects(recordBulk([{...products[0],status}],body,"admin",db));
  await assert.rejects(recordBulk([{...products[0],isDemo:true}],body,"admin",db));
  await assert.rejects(recordBulk([{...products[0],salesChannels:{showroom:false}}],body,"admin",db));
  await assert.rejects(recordBulk(products,request([item("a","p1",5,1.25)]),"admin",db));
  assert.equal(db.commands.length,0);
});
