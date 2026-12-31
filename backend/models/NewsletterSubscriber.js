import mongoose from "mongoose";

const newsletterSubscriberSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    active: Boolean,
    token: { type: String, select: true },
    consentedAt: Date,
    unsubscribedAt: Date,
    source: String,
  },
  { timestamps: true },
);

export default mongoose.model(
  "NewsletterSubscriber",
  newsletterSubscriberSchema,
);
