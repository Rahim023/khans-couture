// ⭐⭐⭐ FINAL CART MODEL (paste into models/cart.js)
import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    title: String,
    price: Number,
    img: String,
    stitching: Boolean, sellingUnit: String,
      quantity: { type: Number, default: 1 },
    size: String,
    colour: { type: String, default: "" },
    color: { type: String, default: "" },
    sku: { type: String, default: "" },
    slug: { type: String, default: "" },
    requiresSize: { type: Boolean, default: false },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },
    consumed: {type:[String], default:undefined},
    items: [cartItemSchema]
  },
  { timestamps: true }
);

export default mongoose.model("Cart", cartSchema);
