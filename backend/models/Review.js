import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    productId: { type: String, default: "" },
    title: { type: String, required: true },
    author: { type: String, maxlength: 80 },
    photo: { type: String, maxlength: 94000 },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true,
      validate: Number.isInteger,
    },
    body: { type: String, required: true, maxlength: 1200 },
    status: {
      type: String,
      enum: ["pending", "published", "hidden"],
      default: "pending",
    },
    verified: { type: Boolean, default: false },
    reply: { type: String, default: "", maxlength: 600 },
    revision: { type: Number, default: 0 },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
schema.index({ user: 1, productId: 1 }, { unique: true });
schema.index({ status: 1, productId: 1, updatedAt: -1 });
export default mongoose.model("Review", schema);
