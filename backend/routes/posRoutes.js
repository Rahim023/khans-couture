import {activity,invoiceRegister} from "../services/desk.js";
import {issueLink} from "../services/invoiceDelivery.js";
import {rateLimit} from "express-rate-limit";
import {buyerCode,salesRegister} from "../services/salesRegister.js";
import {addCustomer} from "../services/studioCustomers.js";
import { invoiceAction } from "../services/invoiceActions.js";
import { searchCustomers } from "../services/posSearch.js";
import { invoicePdf } from "../services/posPdf.js";
import express from "express";
import Product from "../models/Products.js";
import User from "../models/User.js";
import { previewItem } from "../services/demoCatalogue.js";
import { database, mode } from "../services/inventory.js";
import { confirmSale, SaleError } from "../services/pos.js";

// Mounted after both authentication and admin authorization in adminRoutes.
const pos = express.Router();
const lookup = {
  addCustomer,
  products: (ids) =>
    Product.find({ _id: { $in: ids.filter((id) => !previewItem(id)) } })
      .select("title status isDemo salesChannels sellingUnit price")
      .lean(),
  user: (id) => User.findById(id).select("username phone country email role customerId").lean(),
};
const handle = (fn) => async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (mode() !== "postgres")
    return res
      .status(409)
      .json({ message: "PostgreSQL inventory is required." });
  try {
    await fn(req, res, database());
  } catch (e) {
    if (e instanceof SaleError)
      return res.status(409).json({ message: e.message });
    console.error("POS operation failed", e.code || e.name);
    res.status(503).json({
      message:
        "Could not confirm the result. Check Invoices or retry the same request.",
    });
  }
};
pos.post(
  "/sales",
  handle(async (req, res, db) => {
    const receipt = await confirmSale(
      db,
      req.body,
      String(req.user._id),
      lookup,
    );
    res.json(receipt);
  }),
);
pos.get(
  "/customers",
  handle(async (req, res, db) => {
    res.json(await searchCustomers(db, User, req.query.q));
  }),
);
for (const preview of [false, true]) {
  pos.post(
    "/sales/:id/" + (preview ? "preview" : "actions"),
    handle(async (req, res, db) => {
      res.json(
        await invoiceAction(
          db,
          req.params.id,
          req.body,
          String(req.user._id),
          lookup,
          preview,
        ),
      );
    }),
  );
}
pos.get("/sales", handle(async (req,res,db)=>{
  res.json(await salesRegister(db,req.query));
}));
pos.get(
  "/sales/:id",
  handle(async (req, res, db) => {
    const { rows } = await db.query(
      `SELECT s.status,i.snapshot,${buyerCode} AS "customerId" FROM "Invoice" i
       JOIN "Sale" s ON s.id=i."saleId" LEFT JOIN "Customer" c ON c.id=s."customerId" WHERE s.id=$1`,
      [req.params.id],
    );
    if (!rows[0]?.snapshot)
      return res.status(404).json({ message: "Invoice not found." });
    if (rows[0].snapshot.buyer && rows[0].customerId) rows[0].snapshot.buyer.customerId = rows[0].customerId;
    if (rows[0].status==="cancelled") rows[0].snapshot.cancelled=true;
    if (req.query.pdf === "1") {
      const d = rows[0].snapshot,
        doc = invoicePdf(d);
      res.attachment(d.number + ".pdf");
      doc.on("error", () => res.destroy());
      doc.pipe(res);
      doc.end();
      return;
    }
    res.json(rows[0].snapshot);
  }),
);
pos.post("/sales/:id/link", rateLimit({windowMs:60000,limit:30}), handle(async (req,res,db)=>{
  res.json(await issueLink(db,req.params.id,req.body?.phone,lookup));
}));
pos.get("/activity",handle(async(req,res,db)=>res.json(await activity(db))));
pos.get("/invoices",handle(async(req,res,db)=>res.json(await invoiceRegister(db))));
export default pos;
