import { mode } from "../services/inventory.js";
import { changeWithStock } from "../services/websiteStock.js";
import { linkedTailoring } from "../services/websiteOrders.js";
import Order from "../models/orders.js";
import User from "../models/User.js";
import { nextEnquiryId } from "../services/idService.js";
import {
  sendOrderConfirmationCustomerEmail,
  sendOrderConfirmationAdminEmail,
} from "../services/emailService.js";

const normaliseText = (value) => String(value ?? "").trim();

const buildCustomer = (user, supplied = {}) => ({
  userId: String(user?._id || supplied.userId || ""),
  customerId: String(user?.customerId || supplied.customerId || ""),
  name: normaliseText(
    supplied.name || supplied.fullName || user?.username || "Customer",
  ),
  email: normaliseText(supplied.email || user?.email || "").toLowerCase(),
  phone: normaliseText(supplied.phone || user?.phone || ""),
  username: normaliseText(supplied.username || user?.username || ""),
});

const buildShippingAddress = (supplied = {}) => ({
  firstName: normaliseText(supplied.firstName || supplied.first_name || ""),
  lastName: normaliseText(supplied.lastName || supplied.last_name || ""),
  addressLine1: normaliseText(
    supplied.addressLine1 || supplied.address || supplied.address1 || "",
  ),
  addressLine2: normaliseText(supplied.addressLine2 || supplied.address2 || ""),
  city: normaliseText(supplied.city || ""),
  state: normaliseText(supplied.state || ""),
  postalCode: normaliseText(supplied.postalCode || supplied.postal_code || ""),
  country: normaliseText(supplied.country || "India"),
});

const sendOrderEmails = async (order, customer) => {
  try {
    await sendOrderConfirmationCustomerEmail(order, customer);
  } catch (error) {
    console.error("❌ Error sending customer email:", error.code);
  }

  try {
    await sendOrderConfirmationAdminEmail(order, customer);
  } catch (error) {
    console.error("❌ Error sending admin email:", error.code);
  }
};

export const createOrder = async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);
    const { items, totalINR, customer, shippingAddress } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ message: "Order must contain at least one item." });
    }

    const orderCustomer = buildCustomer(user, customer || {});
    const orderShippingAddress = buildShippingAddress(shippingAddress || {});

    if (!orderCustomer.name || !orderCustomer.email || !orderCustomer.phone) {
      return res
        .status(400)
        .json({ message: "Customer name, email, and phone are required." });
    }

    if (
      !orderShippingAddress.firstName ||
      !orderShippingAddress.lastName ||
      !orderShippingAddress.addressLine1 ||
      !orderShippingAddress.city ||
      !orderShippingAddress.postalCode ||
      !orderShippingAddress.country
    ) {
      return res
        .status(400)
        .json({ message: "Complete shipping address is required." });
    }

    const order = await Order.create({
      enquiryId: await nextEnquiryId(), paidPaise: 0,
      user: userId,
      customer: orderCustomer,
      shippingAddress: orderShippingAddress,
      items,
      totalINR: Number(totalINR || 0),
      status: "Pending",
    });

    if (user && user.email) {
      sendOrderEmails(order, user).catch((err) =>
        console.error("Order email error:", err.code),
      );
    }

    res.status(201).json({ success: true, order });
  } catch (err) {
    res.status(500).json({ message: "Unable to complete the order request. Check your orders before retrying." });
  }
};

export const getMyOrders = async (req, res) => {
  try {
    const [orders, jobs] = await Promise.all([
      Order.find({ user: req.user.id, orderId: {$exists:true}, status: {$ne:"Pending"}, hiddenByCustomer: { $ne: true } })
        .select("-checkoutKey -fingerprint -payments.actor")
        .lean(),
      linkedTailoring(req.user.id),
    ]);
    res.json(
      [...orders, ...jobs].sort(
        (a, b) => new Date(b.confirmedAt || b.createdAt) - new Date(a.confirmedAt || a.createdAt),
      ),
    );
  } catch (err) {
    res.status(500).json({ message: "Unable to complete the order request. Check your orders before retrying." });
  }
};

export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "username email phone")
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: "Unable to complete the order request. Check your orders before retrying." });
  }
};

export const getOrder = async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({message:"Check the order reference."});
  try {
    const userId = req.user.id;

    const order = await Order.findOne({
      _id: req.params.id,
      user: userId,
      hiddenByCustomer: { $ne: true },
    }).select("-checkoutKey -fingerprint -payments.actor");

    if (!order) return res.status(404).json({ message: "Order not found" });

    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Unable to complete the order request. Check your orders before retrying." });
  }
};

export const cancelOrder = async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({message:"Check the order reference."});
  try {
    const userId = req.user.id;
    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim().slice(0, 300)
        : "";
    if (!reason)
      return res
        .status(400)
        .json({ message: "Please enter a cancellation reason." });

    const filter = {
      _id: req.params.id,
      user: userId,
      status: { $in: ["Pending", "Ordered", "Processing"] },
      stockTask: { $exists: false },
      $or: [{ paidPaise: 0 }, { paidPaise: { $exists: false } }],
    };
    const change = {
      $unset: { consultationPlan: 1 },
      $inc: { revision: 1 },
      $set: {
        status: "Cancelled",
        cancelledReason: reason,
        consulting: false,
        cancelledAt: new Date(),
        stockDeducted: false,
      },
    };
    let updated = await Order.findOneAndUpdate(
      { ...filter, stockDeducted: { $ne: true } },
      change,
      { new: true },
    ).select("-checkoutKey -fingerprint -payments.actor");
    if (!updated && mode() === "postgres") {
      updated = await changeWithStock(
        { ...filter, stockDeducted: true }, change, "return", null,
      );
    }

    if (!updated)
      return res
        .status(409)
        .json({ message: "This order can no longer be cancelled." });
    res.json(updated);
  } catch (err) {
    res.status(503).json({ message: "Refresh your orders to check cancellation before retrying." });
  }
};

export const deleteOrder = async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({message:"Check the order reference."});
  try {
    const userId = req.user.id;

    const removed = await Order.findOneAndUpdate(
      {
        status: "Cancelled",
        _id: req.params.id,
        user: userId,
      },
      { $set: { hiddenByCustomer: true } },
    );

    if (!removed)
      return res
        .status(409)
        .json({ message: "Only cancelled orders can be deleted." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: "Unable to complete the order request. Check your orders before retrying." });
  }
};
