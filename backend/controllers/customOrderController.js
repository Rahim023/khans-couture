import { saveContact, contactError } from "../services/webContact.js";
import CustomOrder from "../models/CustomOrder.js";
import { uploadImages } from "../services/imageUpload.js";
import { sendAdminNotification, sendCustomerConfirmation } from "../services/emailService.js";
import { nextEnquiryId } from "../services/idService.js";
import User from "../models/User.js";
import { nextCustomerId } from "../services/idService.js";
import { randomBytes } from "crypto";

export const createCustomOrder = async (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const reserved = (process.env.ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase());
    if (!email || reserved.includes(email)) return res.status(400).json({message:"Use a customer email address."});
    let user = await User.findOne({email});
    if (user?.role === "admin") return res.status(400).json({message:"Use a customer email address."});
    const files = req.files || [];
    let imageUrls = [];

    if (files.length) {
      try {
        imageUrls = await uploadImages(files);
      } catch (uploadError) {
        console.error("Image upload failed:", uploadError.name);
        return res.status(502).json({ message: "One or more reference images could not be uploaded. Please try again." });
      }
    }

    const data = {
      orderType: req.body.orderType,
      fullName: req.body.fullName,
      email,
      phone: req.body.phone,
      address: req.body.address,
      outfitType: req.body.outfitType,
      color: req.body.color,
      budget: req.body.budget,
      deliveryDate: req.body.deliveryDate,
      designImages: imageUrls,
      measurements: req.body.measurements ? JSON.parse(req.body.measurements) : undefined,
      fabricPreference: req.body.fabricPreference,
      embroideryDetails: req.body.embroideryDetails,
      specialInstructions: req.body.specialInstructions,
      weddingPieces: req.body.weddingPieces,
      weddingNotes: req.body.weddingNotes,
    };

    if (user && !user.customerId) {
      user.customerId = await nextCustomerId();
      await user.save();
    } else if (!user) {
      const account = {
        username: String(req.body.fullName || "").trim(),
        email,
        emailVerified: false,
        password: randomBytes(16).toString("hex"),
        phone: String(req.body.phone || "").trim(),
        postalCode: "N/A",
        country: "India",
        customerId: await nextCustomerId(),
      };
      user = await saveContact(account,null,key=>User.create({...account,phoneKey:key}));
    }
    const order = await CustomOrder.create({
      ...data,
      enquiryId: await nextEnquiryId(),
      customerId: user.customerId,
      user: user._id,
    });

    // send emails (don't block response)
    sendAdminNotification(order).catch((err) => console.error("Email admin error:", err.code));
    sendCustomerConfirmation(order).catch((err) => console.error("Email customer error:", err.code));

    res.status(201).json(order);
  } catch (err) {
    if (contactError(res,err)) return;
    console.error("Custom order request failed", err.name);
    res.status(500).json({ message: "Failed to create custom order" });
  }
};

export const getCustomOrders = async (req, res) => {
  try {
    const orders = await CustomOrder.find().sort({ createdAt: -1 }).lean();
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch custom orders" });
  }
};

export const getCustomOrderById = async (req, res) => {
  try {
    const order = await CustomOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Not found" });
    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch custom order" });
  }
};

export const updateCustomOrder = async (req, res) => {
  try {
    const updates = req.body;
    if (updates.measurements && typeof updates.measurements === "string") {
      updates.measurements = JSON.parse(updates.measurements);
    }
    const order = await CustomOrder.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!order) return res.status(404).json({ message: "Not found" });
    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Failed to update custom order" });
  }
};

export const deleteCustomOrder = async (req, res) => {
  try {
    const order = await CustomOrder.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete custom order" });
  }
};
