import Product from "../models/Products.js";

export async function restoreProduct(req, res) {
  try {
    // A second restore must never unpublish an item another admin has since published.
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, status: "archived", isDemo: { $ne: true } },
      { $set: { status: "draft" } },
      { runValidators: true, new: true },
    );
    if (!product) {
      return res.status(409).json({ message: "This product is unavailable for restoration. Refresh the catalogue." });
    }
    res.json({ success: true });
  } catch {
    res.status(500).json({ message: "Unable to restore product." });
  }
}
