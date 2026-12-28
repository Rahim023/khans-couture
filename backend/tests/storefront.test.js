import assert from "node:assert/strict";
import test from "node:test";
import { customerLabel } from "../services/customerCount.js";
import { validate } from "../services/businessSettings.js";

test("Public totals exclude admin, linked copies and walk-ins",()=>{
  const users=Array.from({length:166},(_,i)=>({_id:i}));
  assert.equal(customerLabel([...users,{role:"admin"}],[{mongoUserId:"1"},{customerId:"KC-WLK"},{customerId:"KC-123"}]),"160+");
  assert.equal(customerLabel(users.slice(0,9),[{mongoUserId:"1"},{customerId:"KC-WLK"}]),"9");
  assert.equal(customerLabel(users.slice(0,10),[]),"10+");
});
test("A showroom location is optional and restricted to Google Maps",()=>{
  const shop={name:"KC",address:"Punjab",cad:60,usd:80,methods:["Cash"]};
  assert.equal(validate(shop).mapsUrl,"");
  for(const mapsUrl of ["https://maps.app.goo.gl/test","https://www.google.com/maps/place/Test"])
    assert.equal(validate({...shop,mapsUrl}).mapsUrl,mapsUrl);
  for(const mapsUrl of ["javascript:alert(1)","https://google.com.evil.test/maps","https://google.com/url"])
    assert.throws(()=>validate({...shop,mapsUrl}));
});
