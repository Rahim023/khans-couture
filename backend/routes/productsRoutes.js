import express from "express";
import compression from "compression";
import { 
  getAllProducts, 
  getTrendingProducts,
  getProductById, searchProducts, getHomeProducts
} from "../controllers/productController.js";

const router = express.Router();
// Only public catalogue responses are compressed. Private/purchase responses
// never pass through this middleware.
router.use(compression({ threshold: 1024, level: 4 }));

// These responses include current SKU balances.
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/", getAllProducts);
router.get("/trending", getTrendingProducts);
router.get("/search", searchProducts);
router.get("/home", getHomeProducts);

// 🔥 ADD THIS
router.get("/:id", getProductById);

export default router;
