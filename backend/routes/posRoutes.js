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
  user: (id) => User.findById(id).select("username phone email role customerId").lean(),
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
        "Could not confirm the result. Check Sales & invoices or retry the same request.",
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
pos.get(
  "/sales",
  handle(async (req, res, db) => {
    const query = String(req.query.q || "")
      .slice(0, 100)
      .trim();
    const offset = Math.max(
      0,
      Math.min(1000000, parseInt(req.query.offset, 10) || 0),
    );
    const { rows } = await db.query(
      `SELECT s.id,s."invoiceNumber" AS number,s.status,i.snapshot->>'date' AS date,
 i.snapshot->'buyer'->>'name' AS name,i.snapshot->'total' AS total,i.snapshot->'due' AS due
 FROM "Sale" s JOIN "Invoice" i ON i."saleId"=s.id WHERE i.snapshot IS NOT NULL
 AND (NOT $3::boolean OR (s.status<>'cancelled' AND (i.snapshot->>'due')::bigint>0))
 AND strpos(lower(concat_ws(' ',s."invoiceNumber",i.snapshot->'buyer'->>'name',i.snapshot->'buyer'->>'phone')),lower($1))>0
 ORDER BY s."createdAt" DESC,s.id DESC LIMIT 21 OFFSET $2`,
      [query, offset, req.query.outstanding === "true"],
    );
    res.json({ sales: rows.slice(0, 20), more: rows.length > 20 });
  }),
);
pos.get(
  "/sales/:id",
  handle(async (req, res, db) => {
    const { rows } = await db.query(
      'SELECT snapshot FROM "Invoice" WHERE "saleId"=$1',
      [req.params.id],
    );
    if (!rows[0]?.snapshot)
      return res.status(404).json({ message: "Invoice not found." });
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
export default pos;
