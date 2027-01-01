import Order from "../models/orders.js";
import {parseReferences,referenceBatch,readReference} from "../services/enquiryPhotos.js";
import {
  leads,
  linkLead,
  profile,
  appendNote,
} from "../services/customerDesk.js";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { database, mode } from "../services/inventory.js";
import { SaleError } from "../services/pos.js";
import protect from "../middleware/authMiddleware.js";
import { isCustomer } from "../services/studioCustomers.js";
import { customerEnquiries, showroomOrder, capture, tx, updateJob } from "../services/atelier.js";
import {repairCustomer} from "../services/customerRepair.js";
import { addCustomer, directory } from "../services/studioCustomers.js";
export const publicEnquiries = express.Router(),
  atelierAdmin = express.Router();
const route = (fn) => async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (mode() !== "postgres")
      throw new SaleError("The studio requires PostgreSQL inventory.");
    res.json(await fn(database(), req));
  } catch (e) {
    if (e instanceof SaleError)
      return res.status(409).json({ message: e.message });
    console.error("Studio request failed", e.code || e.name);
    res.status(503).json({
      message: "Could not confirm the save. Please retry or reload to verify.",
    });
  }
};
const actor = (req) => req.user.username || String(req.user._id);
publicEnquiries.get("/activity",protect,route(async(pool,req)=>{
 const id=String(req.user._id);
 const [web,jobs]=await Promise.all([
   Order.find({user:id,hiddenByCustomer:{$ne:true}}).select("orderId status updatedAt").lean(),
   pool.query(`SELECT e.reference,e.version,e.work->>'orderId' AS issued FROM "Enquiry" e
     LEFT JOIN "Customer" c ON c.id=e."customerId" WHERE c."mongoUserId"=$1 OR e.work->>'storefrontAdminId'=$1`,[id])
 ]);
 const data={orders:[],enquiries:[]};
 for(const o of web)data[o.orderId&&o.status!=="Pending"?"orders":"enquiries"].push([o._id,0,+o.updatedAt]);
 for(const j of jobs.rows)data[j.issued?"orders":"enquiries"].push([j.reference,0,j.version]);
 return data;
}));
publicEnquiries.get("/mine", protect, route(async (pool, req) => {
  const [custom, web] = await Promise.all([
    customerEnquiries(pool, req.user._id),
    Order.find({ user: req.user._id, hiddenByCustomer: { $ne: true },
      $or: [{ enquiryId: { $exists: true } }, {status: "Pending"}] })
      .select("enquiryId orderId invoiceNumber unavailable consulting paymentRecorded neededBy parentEnquiry deferred.title status items totalINR payments.amount payments.method payments.at createdAt updatedAt cancelledAt deliveredAt confirmedAt").lean(),
  ]);
  const stock = web.map(o => {
    const confirmed = !!o.orderId && o.status !== "Pending" && o.status !== "Cancelled";
    const stage = o.status === "Pending" ? (o.paymentRecorded ? "payment_received" : o.consulting ? "consultation" : "new_enquiry") : o.status.toLowerCase();
    const history = [{stage:"new_enquiry",at:o.createdAt}];
    if (o.confirmedAt && confirmed && stage !== "ordered") history.push({stage:"ordered",at:o.confirmedAt});
    const milestone = {cancelled:o.cancelledAt, delivered:o.deliveredAt, ordered:o.confirmedAt};
    if (stage !== "new_enquiry") history.push({stage,at:milestone[stage] || o.updatedAt});
    return {
      requestId: o._id, deferred:o.deferred?.map(i=>i.title), neededBy:o.neededBy, parentEnquiry:o.parentEnquiry, reference: o.enquiryId || o.orderId, orderId: confirmed ? o.orderId : undefined, confirmed,
      kind: o.unavailable ? "unavailable" : "available", source: "website", stage,
      created: o.createdAt,
      history,
      photos: [],
      pieces: o.items.map(({title,colour,size,quantity,sellingUnit,stitching}) =>
        ({title,colour,size,quantity,sellingUnit,stitching})),
      garment: o.items.map(i => [i.title, i.colour, i.size, "× " + i.quantity + (i.sellingUnit==="metre"?" m":""), i.stitching && "Stitching requested"].filter(Boolean).join(" · ")).join(", "),
      productId: o.items[0]?.productId, quote: Math.round(o.totalINR * 100), payments: o.payments || [],
    };
  });
  return [...custom, ...stock].sort((a,b) => new Date(b.created) - new Date(a.created));
}));
publicEnquiries.post(
  "/",
  rateLimit({
    windowMs: 600000,
    limit: 25,
    message: { message: "Please wait a few minutes before trying again." },
  }),
  protect,
  parseReferences,
  route(async(pool,req)=>{
    if(req.body?.photoCount&&!req.references)throw new SaleError("Please attach your reference photos again.");
    const batch=req.references ? await referenceBatch(req.references) : null;
    let saved=false;
    try{
      return await tx(pool,async db=>{
        const id = String(req.user._id);
        const customer = isCustomer(req.user);
        const result = await capture(db, req.body, null,
          customer ? id : null, batch, customer ? null : id);
        // A lost COMMIT response must never delete photos from a saved enquiry.
        saved=true;
        return result;
      });
    }catch(error){
      if(batch&&!saved)await batch.discard();
      throw error;
    }
  }),
);
publicEnquiries.get("/:reference/photos/:index",protect,(req,res)=>readReference(req,res));
atelierAdmin.post("/showroom-orders",route((pool,req)=>tx(pool,db=>showroomOrder(db,req.body,actor(req)))));
atelierAdmin.get("/enquiries/:reference/photos/:index",(req,res)=>readReference(req,res,true));
atelierAdmin.get(
  "/customers",
  route((pool) => directory(pool)),
);
atelierAdmin.post(
  "/customers",
  route((pool, req) =>
    tx(pool, (db) => addCustomer(db, req.body.name, req.body.phone, req.body.email)),
  ),
);
atelierAdmin.post("/customers/:key/repair", route((pool,req)=>
  tx(pool, db=>repairCustomer(db,req.params.key,req.body,String(req.user._id)))));
atelierAdmin.get(
  "/enquiries",
  route(
    async (pool) =>
      (
        await pool.query(`SELECT e.id,reference,kind,source,contact,e.phone,details,consent,e."customerId","tailoringId",work,version,
 to_char(e."followUp",'YYYY-MM-DD') AS "followUp",e."createdAt" AT TIME ZONE 'UTC' AS "createdAt", c."customerId" AS "customerCode"
 FROM "Enquiry" e LEFT JOIN "Customer" c ON e."customerId"=c.id ORDER BY e."createdAt" DESC`)
      ).rows,
  ),
);
atelierAdmin.post(
  "/enquiries",
  route((pool, req) => tx(pool, (db) => capture(db, req.body, actor(req)))),
);
atelierAdmin.patch(
  "/enquiries/:id",
  route((pool, req) =>
    tx(pool, (db) => updateJob(db, req.params.id, req.body, actor(req))),
  ),
);

// These routes inherit protect and requireAdmin from adminRoutes.
atelierAdmin.get(
  "/leads",
  route((pool) => leads(pool)),
);
atelierAdmin.post(
  "/leads/:id/link",
  route((pool, req) =>
    tx(pool, (db) => linkLead(db, req.params.id, req.body, req.user)),
  ),
);
atelierAdmin.get(
  "/customers/:key/profile",
  route((pool, req) => profile(pool, req.params.key)),
);
atelierAdmin.post(
  "/customers/:key/notes",
  route((pool, req) => appendNote(pool, req.params.key, req.body, req.user)),
);
