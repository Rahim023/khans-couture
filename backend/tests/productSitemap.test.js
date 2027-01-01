import test from "node:test";
import assert from "node:assert/strict";
import Product from "../models/Products.js";
import {productSitemap} from "../services/productSitemap.js";

test("Product sitemap asks for public IDs only and encodes special characters", async t => {
  let xml;
  const items = [];
  t.mock.method(Product,"find",filter => {
    assert.deepEqual(filter.status.$nin, ["draft","archived"]);
    assert.equal(filter["salesChannels.online"].$ne,false);
    assert.equal(filter.isDemo.$ne,true);
    return {select(fields){assert.equal(fields,"_id");return {lean:async()=>items}}};
  });
  const res = {set(){return this},type(mime){assert.equal(mime,"application/xml");return this},send(body){xml=body}};
  const run = () => productSitemap({},res,error=>{throw error});
  await run();
  assert.ok(xml.includes("/products</loc>"));
  items.push({_id:"KC & 1"}, {_id:".."});
  await run();
  assert.ok(xml.includes("https://khanscouture.com/product/KC%20%26%201</loc>"));
  assert.equal(xml.match(/<url>/g).length,1);
});
