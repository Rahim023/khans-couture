import {test} from "node:test";
import assert from "node:assert/strict";
import {metadata, pages, origin, headTags} from "./src/search.mjs";

test("Public URLs have unique page titles and private routes have no canonical",()=>{
  const titles = new Set();
  for(const path of Object.keys(pages)){
    const meta=metadata(path);
    assert.equal(meta.url,origin+path);
    assert.ok(meta.description);
    titles.add(meta.title);
  }
  assert.equal(titles.size,Object.keys(pages).length);
  for(const path of ["/account","/admin","/invoice","/cart","/my-atelier","/login","/not-found"]){
    assert.match(metadata(path).robots,/^noindex/);
    assert.equal(metadata(path).url,undefined);
  }
});
test("Product markup follows real inventory and omits samples and variable prices",()=>{
  const path="/product/kc1";
  const sample={title:"Suit",price:4000,inventoryMode:"postgres",variants:[{stock:0},{stock:1}],description:"</script>"};
  const meta = metadata(path,sample,"https://cdn.example.com/1.jpg");
  assert.equal(meta.schema.offers.availability,"https://schema.org/InStock");
  assert.equal(meta.schema.offers.priceCurrency,"INR");
  assert.equal(headTags(meta).at(-1)[2].includes("</script>"),false);
  assert.equal(metadata(path,{...sample,priceFrom:true}).schema,undefined);
  assert.match(metadata(path,{...sample,isDemo:true}).robots,/^noindex/);
  assert.match(metadata(path,null,null,true).robots,/^noindex/);
});
