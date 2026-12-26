import express from "express";
import { 
  getAllProducts, 
  getTrendingProducts,
  getProductById
} from "../controllers/productController.js";

const router = express.Router();

// These responses include current SKU balances.
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/", getAllProducts);
router.get("/trending", getTrendingProducts);

// 🔥 ADD THIS
router.get("/:id", getProductById);

export default router;
