import "dotenv/config";
import Sequence from "../models/Sequence.js";
import User from "../models/User.js";

const CUSTOMER_PREFIX = process.env.CUSTOMER_ID_PREFIX || "KC-1";
const ORDER_PREFIX = process.env.ORDER_ID_PREFIX || "ORD-1";

export const nextSequence = async (key) => {
  const sequence = await Sequence.findByIdAndUpdate(
    key,
    { $inc: { value: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return sequence.value;
};

export const nextCustomerId = async () => {
  const value = await nextSequence("customer");
  return `${CUSTOMER_PREFIX}${String(value).padStart(4, "0")}`;
};

export const nextEnquiryId = async () =>
  "ENQ-" + String(await nextSequence("enquiry")).padStart(6, "0");

export const nextOrderId = async () => {
  const value = await nextSequence("order");
  return `${ORDER_PREFIX}${String(value).padStart(4, "0")}`;
};

export const backfillVisibleIds = async () => {
  const users = await User.find({ $or: [{ customerId: { $exists: false } }, { customerId: "" }] }).sort({ createdAt: 1 });
  for (const user of users) {
    user.customerId = await nextCustomerId();
    await user.save();
  }

  // Only the paid invoice workflow may assign order numbers.
};
