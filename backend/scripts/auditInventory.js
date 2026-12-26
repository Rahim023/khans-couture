// Read only. No migrations, no data seeding, no creation of indexes.
import "dotenv/config";
import mongoose from "mongoose";
import {mode,database} from "../services/inventory.js";
import {normalizeProduct} from "../utils/normalizeProduct.js";

let db;
try{
 if(!process.env.MONGO_URL)throw Error("No MONGO_URL");
 await mongoose.connect(process.env.MONGO_URL,{autoCreate:false,autoIndex:false,serverSelectionTimeoutMS:6000});
 const products=await mongoose.connection.db.collection("Products").find({}).toArray();
 const signatures=await mongoose.connection.db.collection("signatures").countDocuments({});
 console.log("Mongo database",mongoose.connection.name,"Products",products.length,"legacy signatures",signatures,"stock mode",mode());
 const live=products.filter(p=>!p.isDemo&&p.status!=="draft"&&p.status!=="archived"&&p.salesChannels?.online!==false);
 console.log("Online candidates",live.length,"explicit demo records",products.filter(p=>p.isDemo).length);
 const report=[];
 const codes=new Set();
 let balances;
 if(mode()!=="mongo"){
  db=database();
  const result=await db.query(`SELECT r."sourceId",sum(i.quantity-i.reserved) AS available
    FROM "ProductReference" r JOIN "Inventory" i ON r.id=i."productId"
    JOIN "ProductVariant" v ON v.id=i."variantId" AND v."productId"=r.id
    WHERE r."sourceType"='products' GROUP BY r."sourceId"`);
  balances=new Map(result.rows.map(r=>[r.sourceId,Number(r.available)]));
 }
 for(const p of live){
  const product=normalizeProduct(p);
  const flags=[];
  if(!p.collections?.length)flags.push("check collection");
  if(!product.img)flags.push("missing image");
  if(!p.productCode)flags.push("using ID as code");
  if(codes.has(product.productCode))flags.push("duplicate code");
  codes.add(product.productCode);
  if(!Number.isFinite(p.price)||p.price<0)flags.push("check price");
  if(!Number.isSafeInteger(p.stock)||p.stock<0)flags.push("check Mongo stock");
  if(balances&&!balances.has(product.id))flags.push("no PostgreSQL SKU");
  else if(balances&&balances.get(product.id)!==p.stock)flags.push("stock differs");
  if(flags.length)report.push({id:product.id,review:flags.join(", ")});
 }
 console.table(report);
 console.log("Products needing review",report.length,". No records changed. Confirm real inventory manually.");
}catch{
 console.error("Audit unavailable. Check MONGO_URL, database connectivity and, in setup/postgres mode, DATABASE_URL and migrations.");
 process.exitCode=1;
}finally{
 if(db)await db.end();
 await mongoose.disconnect();
}
