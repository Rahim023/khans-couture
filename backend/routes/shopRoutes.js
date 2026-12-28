import express from "express";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";

import {
  addToCart,
  getCart,
  removeFromCart,
  clearCart
} from "../controllers/cartController.js";

import {
  getAllOrders,
  getMyOrders,
  getOrder,
  cancelOrder,
  deleteOrder
} from "../controllers/orderController.js";

const router = express.Router();

// CART ROUTES
router.get("/cart", protect, getCart);
router.post("/cart/add", protect, addToCart);
router.delete("/cart/clear", protect, clearCart);
router.delete("/cart/:id", protect, removeFromCart);

// ORDER ROUTES
router.get("/orders", protect, requireAdmin, getAllOrders);
router.get("/orders/my-orders", protect, getMyOrders);
router.post("/orders", protect, (_req, res) => res.status(410).json({
  message: "Online order creation is disabled. Please complete your enquiry through WhatsApp.",
}));
router.put("/orders/cancel/:id", protect, cancelOrder);
router.get("/orders/:id", protect, getOrder);
router.delete("/orders/delete/:id", protect, deleteOrder);

export default router;
