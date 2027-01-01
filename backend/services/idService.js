import { isCustomer } from "./customerCount.js";
import "dotenv/config";
import Sequence from "../models/Sequence.js";
import User from "../models/User.js";

const CUSTOMER_PREFIX = process.env.CUSTOMER_ID_PREFIX || "KC-1";
const ORDER_PREFIX = process.env.ORDER_ID_PREFIX || "ORD-1";

export const nextSequence = async (key) => {
  const sequence = await Sequence.findByIdAndUpdate(
    key,
    { $inc: { value: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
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

// Admin credentials get a separate public identifier. Retain the customer
// reference solely for existing account, invoice and showroom relationships.
export async function adminNumber(user) {
  if (isCustomer(user)) return null;
  if (user.adminId) return user.adminId;
  const adminId = "KC-ADM-" + (await nextSequence("admin"));
  const assigned = await User.findOneAndUpdate(
    { _id: user._id, adminId: null },
    { $set: { adminId } },
    { new: true, timestamps: false },
  ).select("adminId");
  return (
    assigned?.adminId ||
    (await User.findById(user._id).select("adminId"))?.adminId
  );
}
export const backfillVisibleIds = async () => {
  const admins = await User.find({
    adminId: null,
    $or: [
      { role: "admin" },
      {
        email: {
          $in: (process.env.ADMIN_EMAILS || "")
            .toLowerCase()
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        },
      },
    ],
  }).sort({ createdAt: 1, _id: 1 });
  for (const admin of admins) await adminNumber(admin);
  const users = await User.find({
    $or: [{ customerId: { $exists: false } }, { customerId: "" }],
  }).sort({ createdAt: 1 });
  for (const user of users) {
    if (!isCustomer(user)) continue;
    user.customerId = await nextCustomerId();
    await user.save();
  }

  // Only the paid invoice workflow may assign order numbers.
};
