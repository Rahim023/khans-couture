import test from "node:test";
import assert from "node:assert/strict";
import {buildStockPreview,stockBatchPayload} from "./stockMovements.mjs";
const row=(id,quantity,reserved,unit="piece",status="published")=>({p:{_id:id,title:id,sellingUnit:unit,status},b:{id,sku:id,quantity,reserved}});
const rows=[row("a",5,2),row("b",4.5,1.25,"metre")];
test("preview respects SKU units, individual overrides and reserved quantities",()=>{
  const preview=buildStockPreview(rows,"purchase","Stock delivery","2",{b:"1.25"});
  assert.deepEqual(preview.map(r=>[r.id,r.next,r.reserved,r.unit]),[["a",7,2,"pcs"],["b",5.75,1.25,"m"]]);
  let counter=0;
  const payload=stockBatchPayload(preview,"purchase"," Stock delivery ",()=>String(++counter));
  assert.deepEqual(payload,{type:"purchase",reason:"Stock delivery",items:[
    {productId:"a",id:"a",quantity:2,expected:5,requestId:"1"},
    {productId:"b",id:"b",quantity:1.25,expected:4.5,requestId:"2"},
  ]});
});
test("stock preview rejects missing, stale/invalid, no-op and insufficient quantities",()=>{
  for(const [type,reason,quantity,overrides] of [
    ["purchase","","1",{}],["purchase","note","",{}],["purchase","note","1.25",{}],
    ["sale","note","4",{}],["correction","note","1",{}],["correction","note","5",{}],
    ["damage","note","0",{}],["purchase","note","1",{b:"1.234"}],
  ])assert.throws(()=>buildStockPreview(rows,type,reason,quantity,overrides));
  assert.throws(()=>buildStockPreview([row("a",5,0,"piece","draft")],"sale","note","1"));
  assert.throws(()=>buildStockPreview([rows[0],rows[0]],"purchase","note","1"));
});
test("zero correction and decimal return work for suitable stock lines",()=>{
  assert.equal(buildStockPreview([row("c",4,0)],"correction","count","0")[0].next,0);
  assert.equal(buildStockPreview([rows[1]],"return","return","0.25")[0].next,4.75);
});
