import test from "node:test";
import assert from "node:assert/strict";
import {parseBulkProductEdit,validateBulkProduct} from "../services/bulkProductEdit.js";

const parse=(changes,mode="postgres",ids=["product-a","product-b"])=>parseBulkProductEdit({ids,changes},mode);
const product={title:"Noor",status:"draft",price:0,stock:8,productCode:"KC-001",images:[{url:"photo"}],fabric:{top:"Silk",bottom:"Cotton"},collections:["unstitched"]};
test("Bulk edit sets only requested safe fields and preserves stock, images and other attributes",()=>{
  const edit=parse({price:4999.95,cost:2850.25,fabricTop:"velvet",channel:"both",featured:true});
  assert.deepEqual(edit.updates,{price:4999.95,"fabric.top":"Velvet","salesChannels.online":true,"salesChannels.showroom":true,trending:true,"merchandising.isFeatured":true});
  assert.equal(edit.cost,2850.25);
  assert.equal(validateBulkProduct(product,edit).updates["fabric.top"],"Velvet");
  assert.equal(product.stock,8);
  assert.equal(product.fabric.bottom,"Cotton");
});
test("Reject unsafe edits, invalid decimal amounts and selections",()=>{
  for(const changes of [{stock:0},{images:[]},{productCode:"x"},{title:"x"},{price:4.555},{price:-1},{cost:0},{status:"archived"},{collections:[]},{channel:"invalid"},{category:""},{embroideryEnabled:false,techniques:["Hand"]},{lowStockThreshold:1.5},{}]) assert.throws(()=>parse(changes));
  assert.throws(()=>parse({cost:1},"mongo"));
  assert.throws(()=>parse({price:1},"postgres",[]));
  assert.throws(()=>parse({price:1},"postgres",["a","a"]));
});
test("Publishing requires a positive price; archived/demo and metre protections are preserved",()=>{
  assert.throws(()=>validateBulkProduct(product,parse({status:"published"})));
  assert.doesNotThrow(()=>validateBulkProduct(product,parse({status:"published",price:100.25})));
  assert.doesNotThrow(()=>validateBulkProduct(product,parse({price:0})));
  assert.throws(()=>validateBulkProduct({...product,isDemo:true},parse({brand:"KC"})));
  assert.throws(()=>validateBulkProduct({...product,status:"archived"},parse({brand:"KC"})));
  assert.throws(()=>validateBulkProduct({...product,sellingUnit:"metre"},parse({collections:["luxury-pret"]})));
  assert.throws(()=>validateBulkProduct({...product,status:"published",price:100},parse({price:0})));
});

test("Endpoint reports partial results and updates only eligible products",async t=>{
 const {default:Product}=await import("../models/Products.js");
 const {bulkEditAdminProducts}=await import("../controllers/adminController.js");
 const oldMode=process.env.KC_INVENTORY_MODE;
 process.env.KC_INVENTORY_MODE="mongo";
 t.after(()=>{if(oldMode===undefined)delete process.env.KC_INVENTORY_MODE;else process.env.KC_INVENTORY_MODE=oldMode});
 const rows=[{...product,_id:"good"},{...product,_id:"demo",isDemo:true},{...product,_id:"archived",status:"archived"}];
 t.mock.method(Product,"find",filters=>({lean:async()=>rows.filter(r=>filters._id.$in.includes(r._id))}));
 const writes=[];
 t.mock.method(Product,"findOneAndUpdate",async (guard,patch,options)=>{
   writes.push({guard,patch,options});return {...rows[0],...patch.$set};
 });
 const res={statusCode:200,status(n){this.statusCode=n;return this},json(body){this.body=body;return this}};
 await bulkEditAdminProducts({body:{ids:["good","demo","archived","missing"],changes:{price:125.75}}},res);
 assert.equal(res.statusCode,200);
 assert.deepEqual(res.body.results.map(r=>r.ok),[true,false,false,false]);
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0].patch,{$set:{price:125.75}});
 assert.deepEqual(writes[0].guard,{_id:"good",status:{$ne:"archived"},isDemo:{$ne:true}});
 assert.equal(writes[0].options.runValidators,true);
});
