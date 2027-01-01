import {adminNumber} from "../services/idService.js";
import {validPostal} from "../services/contactValidation.js";
import { phoneKey } from "../services/customerIdentity.js";
import { saveContact, contactError } from "../services/webContact.js";
import User from "../models/User.js";
const fields = ["username", "phone", "country", "postalCode"];
const addressKeys = [
  "label",
  "recipient",
  "street",
  "city",
  "region",
  "postalCode",
  "country",
];
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const valid = (v) => v.length > 0 && v.length <= 150;
const profile = async (user) => ({
  adminId: await adminNumber(user),
  ...Object.fromEntries(fields.map((k) => [k, user[k]])),
  email: user.email,
  contactNumber: user.phone ? "+" + phoneKey(user.phone,user.country) : "",
  customerId: user.customerId,
  addresses: user.addresses || [],
});
export async function getProfile(req, res) {
  try {
    const u = await User.findById(req.user.id).select("+addresses");
    return u ? res.json(await profile(u)) : res.sendStatus(404);
  } catch {
    return res.status(500).json({ message: "Could not load account." });
  }
}
export async function editProfile(req, res) {
  const patch = Object.fromEntries(
    fields.map((k) => [k, clean(req.body?.[k])]),
  );
  if (
    !Object.values(patch).every(valid) ||
    !validPostal(patch.country,patch.postalCode) ||
    !/^\+?[\d() .-]+$/.test(patch.phone) ||
    !/^\d{7,15}$/.test(patch.phone.replace(/\D/g, ""))
  )
    return res
      .status(400)
      .json({
        message: "Check your name, country, postal code and phone number.",
      });
  const addresses = req.body.addresses;
  if (!Array.isArray(addresses) || addresses.length > 8)
    return res.status(400).json({ message: "Save up to eight addresses." });
  patch.addresses = addresses.map((a) =>
    Object.fromEntries(addressKeys.map((k) => [k, clean(a?.[k])])),
  );
  if (
    patch.addresses.some((a) =>
      !validPostal(a.country,a.postalCode) || addressKeys.some((k) =>
        k === "region" ? a[k].length > 150 : !valid(a[k]),
      ),
    )
  )
    return res.status(400).json({ message: "Complete the delivery address." });
  try {
    const user = await saveContact(patch, req.user.id, key => User.findByIdAndUpdate(
      req.user.id,
      { $set: {...patch,phoneKey:key} },
      { new: true, runValidators: true },
    ).select("+addresses"));
    if (!user) return res.sendStatus(404);
    return res.json(await profile(user));
  } catch (error) {
    if (contactError(res,error)) return;
    return res.status(500).json({ message: "Unable to save your changes." });
  }
}
