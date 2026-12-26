import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Product from "../models/Products.js";
import routes from "../routes/adminRoutes.js";
import cloudinary from "cloudinary";
import {uploadImages,uploadImageDetails} from "../services/imageUpload.js";

test("Inventory endpoints require the admin role and reject demo stock",async t=>{
 process.env.JWT_SECRET="test-only";
 process.env.KC_INVENTORY_MODE="setup";
 t.mock.method(User,"findById",role=>({select:async()=>({role,_id:"example"})}));
 t.mock.method(Product,"findById",()=>({lean:async()=>({_id:"demo",isDemo:true})}));
 const app=express();
 app.use(express.json(),routes);
 const server=app.listen(0,"127.0.0.1");await once(server,"listening");
 t.after(()=>server.close());
 const url="http://127.0.0.1:"+server.address().port+"/inventory";
 const request=(role,path="",method="GET")=>fetch(url+path,{method,headers:role?{Authorization:"Bearer "+jwt.sign({id:role},process.env.JWT_SECRET)}:{}});
 assert.equal((await request(null)).status,401);
 assert.equal((await request("user","/demo","POST")).status,403);
 assert.deepEqual(await (await request("admin")).json(),{mode:"setup"});
 assert.equal((await request("admin","/demo","POST")).status,404);
});
test("Product uploads retain Cloudinary public IDs and custom orders keep URL arrays",async t=>{
 for(const key of ["CLOUDINARY_CLOUD_NAME","CLOUDINARY_API_KEY","CLOUDINARY_API_SECRET"])process.env[key]="fixture";
 t.mock.method(cloudinary.v2.uploader,"upload_stream",(_,cb)=>({end:()=>cb(null,{secure_url:"https://example.test/a",public_id:"kc/a"})}));
 assert.deepEqual(await uploadImageDetails([{}]),[{url:"https://example.test/a",publicId:"kc/a"}]);
 assert.deepEqual(await uploadImages([{}]),["https://example.test/a"]);
});
