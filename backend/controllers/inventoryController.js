import {clean} from "../services/catalogueSettings.js";
import {previewItem} from "../services/demoCatalogue.js";
import Product from "../models/Products.js";
import { mode, detail, record, recordBulk, validateBulkRequest, StockError } from "../services/inventory.js";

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


export async function bulkInventory(req, res) {
  try {
    if (mode() === "mongo")
      return res.status(409).json({ message: "PostgreSQL inventory is disabled." });
    const lines = validateBulkRequest(req.body);
    const productIds = [...new Set(lines.map(line => line.productId))];
    const products = await Product.find({ _id: { $in: productIds } }).lean();
    const real = products.filter(p => !previewItem(p._id));
    const results = await recordBulk(real, req.body, String(req.user._id));
    res.status(201).json({ results });
  } catch (error) {
    if (error instanceof StockError)
      return res.status(error.status).json({ message: error.message, rowId: error.rowId });
    res.status(503).json({ message: "Bulk save could not be confirmed. Reload stock and review movement history before retrying." });
  }
}
