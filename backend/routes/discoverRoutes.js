import express from "express";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import { normalizeProduct, normalizeSignature } from "../utils/normalizeProduct.js";

const router = express.Router();

// GET /api/discover
router.get("/", async (req, res) => {
  try {
    // Fetch 2 signature and 2 normal products for spotlight
    const signatureItems = await Signature.find().limit(2);
    const productItems = await Product.find().limit(2);

    const spotlight = [
      ...signatureItems.map(normalizeSignature),
      ...productItems.map(normalizeProduct),
    ].slice(0, 4).map(p => ({
      id: p._id || p.id,
      title: p.title,
      img: p.img,
      isSignature: Boolean(p.signatureBadge || p.limitedEdition),
    }));

    // Fetch 3 products for curated tiles
    const curatedTiles = await Product.find().limit(3);
    const tiles = curatedTiles.map(normalizeProduct).map(p => ({
      id: p._id,
      title: p.title,
      img: p.img,
    }));

    res.status(200).json({ spotlight, tiles });
  } catch (err) {
    console.error("❌ Discover fetch error:", err);
    res.status(500).json({ success: false, message: "Server error fetching discover data" });
  }
});

export default router;
