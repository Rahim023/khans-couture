import {clean} from "../services/catalogueSettings.js";
import {previewItem} from "../services/demoCatalogue.js";
import Product from "../models/Products.js";
import { mode, detail, record, StockError } from "../services/inventory.js";

export async function inventory(req, res) {
  try {
    const current = mode();
    if (!req.params.id) return res.json({ mode: current });
    if (current === "mongo")
      return res
        .status(409)
        .json({ message: "PostgreSQL inventory is disabled." });
    const product = await Product.findById(req.params.id).lean();
    if (!product || product.isDemo || previewItem(product._id))
      return res
        .status(404)
        .json({ message: "Catalogue product unavailable." });
    if(req.body?.type==="sale"&&(product.status==="draft"||product.status==="archived"||product.salesChannels?.showroom===false))throw new StockError("Only published showroom products can be sold.")
    if (req.method === "POST")
      return res
        .status(201)
        .json(await record(product, {...req.body,size:clean("size",req.body?.size),colour:clean("colour",req.body?.colour)}, String(req.user._id)));
    res.set("Cache-Control", "no-store");
    res.json(await detail(String(product._id)));
  } catch (e) {
    if (e instanceof StockError)
      return res.status(e.status).json({ message: e.message });
    res
      .status(503)
      .json({
        message:
          "Inventory unavailable. Verify DATABASE_URL and the Prisma migrations.",
      });
  }
}
