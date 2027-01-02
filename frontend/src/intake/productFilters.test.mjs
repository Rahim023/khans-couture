import test from "node:test";
import assert from "node:assert/strict";
import {filterProducts} from "./productFilters.mjs";
const rows=[
  {_id:"1",title:"Noor",category:"Suit",stock:0,status:"draft",collections:["luxury-pret"],colours:["Green"],fabric:{top:"Velvet"},salesChannels:{online:true,showroom:false}},
  {_id:"2",title:"Ivory",category:"Lehenga",stock:4,status:"published",collections:["bridals"],balances:[{sku:"KC-123"}],salesChannels:{online:true,showroom:true}},
  {_id:"3",title:"Archive",status:"archived",stock:2},
];
const ids=(filters={},q="",archive=false)=>filterProducts(rows,filters,q,archive).map(r=>r._id);
test("Product catalogue filters combine search, collection, visibility, stock and channel",()=>{
 assert.deepEqual(ids(),["1","2"]);
 assert.deepEqual(ids({collection:"luxury-pret",status:"draft",availability:"zero",channel:"online"},"velvet"),["1"]);
 assert.deepEqual(ids({channel:"both"}),["2"]);
 assert.deepEqual(ids({availability:"in-stock"},"KC-123"),["2"]);
 assert.deepEqual(ids({category:"Lehenga"},"Noor"),[]);
 assert.deepEqual(ids({},"",true),["3"]);
});
