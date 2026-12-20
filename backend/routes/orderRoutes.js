import express from "express";
import auth from "../middleware/authMiddleware.js";
import {
  getAllOrders,
  getMyOrders,
  getOrder,
  cancelOrder,
  deleteOrder,
} from "../controllers/orderController.js";

const router = express.Router();

router.get("/", auth, getAllOrders);
router.get("/my-orders", auth, getMyOrders);
router.post("/", auth, (_req, res) => res.status(410).json({
  message: "Online order creation is disabled. Please complete your enquiry through WhatsApp.",
}));
router.put("/cancel/:id", auth, cancelOrder);
router.get("/:id", auth, getOrder);
router.delete("/:id", auth, deleteOrder);

export default router;
