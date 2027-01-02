import test from "node:test";
import assert from "node:assert/strict";
import {available,matches,fields,resetFilters,filterLabel} from "./catalogueFilters.mjs";
const zero={title:"Moss Zari",price:10000,stock:9,inventoryMode:"postgres",variants:[{stock:0}],category:"Sharara",colours:["Olive"],fabric:{top:"Velvet"}};
const stock={title:"Ivory",price:6000.50,stock:2,category:"Suit",colours:["Ivory"],fabric:{top:"Silk"}};
const convert=x=>x;
test("Actual tracked stock controls made-on-demand labels, including old availability links",()=>{
 assert.equal(available(zero),false);
 assert.equal(available(stock),true);
 assert.deepEqual(fields.Availability(zero),["Made on demand"]);
 for(const label of ["Made on demand","Out of stock"]){
  const q=new URLSearchParams([["Availability",label]]);
  assert(matches(zero,q,convert));
  assert(!matches(stock,q,convert));
 }
 assert.equal(filterLabel("Availability","Out of stock"),"Made on demand");
});
test("Catalogue filters combine search, multiple options and currency-specific price bounds",()=>{
 const q=new URLSearchParams([["Colour","Ivory"],["Colour","Olive"],["Fabric","Velvet"],["min","99.99"],["max","100.01"],["q","moss"]]);
 assert(matches(zero,q,x=>x/100));
 assert(!matches(stock,q,x=>x/100));
 assert(!matches(zero,q,convert));
});
test("Reset filters retains sort and optional search, clears pagination",()=>{
 const q=new URLSearchParams([["sort","Newest first"],["q","Noor"],["page","2"],["Colour","Olive"],["min","1"]]);
 assert.equal(resetFilters(q).toString(),new URLSearchParams([["sort","Newest first"],["q","Noor"]]).toString());
 assert.equal(resetFilters(q,true).toString(),new URLSearchParams([["sort","Newest first"]]).toString());
});
