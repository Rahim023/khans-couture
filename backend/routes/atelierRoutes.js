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
import { customerEnquiries, capture, tx, updateJob } from "../services/atelier.js";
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
publicEnquiries.get("/mine",protect,route((pool,req)=>customerEnquiries(pool,req.user._id)));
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
