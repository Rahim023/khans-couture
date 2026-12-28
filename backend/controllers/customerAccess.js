import {validPassword,validPostal} from "../services/contactValidation.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  createHmac,
  createPublicKey,
  randomBytes,
  randomInt,
} from "node:crypto";
import User from "../models/User.js";
import { nextCustomerId } from "../services/idService.js";
import { saveContact, contactError } from "../services/webContact.js";
import { getEmailTransporter } from "../config/emailConfig.js";
import { generateToken } from "./authController.js";

const clean = (v) => (typeof v === "string" ? v.trim() : "");
const clientId = () =>
  clean(process.env.GOOGLE_CLIENT_ID || process.env.google_client_ID);
export const googleConfig = (_req, res) => res.json({ clientId: clientId() });
let keys,
  pending,
  expires = 0;
async function publicKeys() {
  if (keys && Date.now() < expires) return keys;
  if (!pending)
    pending = (async () => {
      const response = await fetch(
        "https://www.googleapis.com/oauth2/v3/certs",
        { signal: AbortSignal.timeout(5000), redirect: "error" },
      );
      if (!response.ok) throw Error("Google unavailable");
      const body = await response.json();
      const age = Number(
        response.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ||
          300,
      );
      keys = new Map(
        body.keys
          .filter(
            (k) => k.kty === "RSA" && k.alg === "RS256" && k.use === "sig",
          )
          .map((k) => [k.kid, createPublicKey({ key: k, format: "jwk" })]),
      );
      expires =
        Date.now() +
        Math.max(0, age - Number(response.headers.get("age") || 0)) * 1000;
      return keys;
    })().finally(() => {
      pending = null;
    });
  return pending;
}
export async function verifyGoogle(credential) {
  if (!clientId() || typeof credential !== "string" || credential.length > 8192)
    throw Error("Invalid credential");
  const header = jwt.decode(credential, { complete: true })?.header;
  if (header?.alg !== "RS256" || !header.kid) throw Error("Invalid token");
  const key = (await publicKeys()).get(header.kid);
  if (!key) throw Error("Unknown key");
  const claims = jwt.verify(credential, key, {
    algorithms: ["RS256"],
    audience: clientId(),
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    maxAge: "1h",
  });
  if (
    !claims.exp ||
    !clean(claims.sub) ||
    claims.email_verified !== true ||
    !clean(claims.email).includes("@") ||
    (claims.azp && claims.azp !== clientId())
  )
    throw Error("Invalid identity");
  return claims;
}
export async function googleLogin(req, res) {
  let identity;
  try {
    identity = await verifyGoogle(req.body?.credential);
  } catch {
    return res
      .status(401)
      .json({
        message: "Google sign-in could not be verified. Please try again.",
      });
  }
  const email = identity.email.trim().toLowerCase();
  const reserved = String(process.env.ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map(clean);
  const deny = () =>
    res
      .status(403)
      .json({ message: "Use your email and password to access this account." });
  try {
    if (reserved.includes(email)) return deny();
    let user = await User.findOne({ googleSubject: identity.sub }).select(
      "+googleSubject",
    );
    if (user && user.email !== email) return deny();
    if (!user) user = await User.findOne({ email }).select("+googleSubject");
    if (user) {
      if (
        user.role === "admin" ||
        !user.emailVerified ||
        (user.googleSubject && user.googleSubject !== identity.sub)
      )
        return deny();
      if (!user.googleSubject) {
        // Prove control of the existing KC account before linking a new provider.
        if (!req.body.password) return res.json({ link: true, email });
        if (
          typeof req.body.password !== "string" ||
          !(await user.matchPassword(req.body.password))
        )
          return deny();
        user = await User.findOneAndUpdate(
          {
            _id: user._id,
            email,
            role: "customer",
            password: user.password,
            googleSubject: { $exists: false },
          },
          { $set: { googleSubject: identity.sub } },
          { new: true },
        );
        if (!user) return deny();
      }
    } else {
      // Google may not control a third-party mailbox. Use email verification for those signups.
      if (!email.endsWith("@gmail.com") && !identity.hd)
        return res
          .status(409)
          .json({
            message:
              "Create your account with email verification first, then link Google.",
          });
      if (!req.body.profile)
        return res.json({
          complete: true,
          email,
          username: clean(identity.name),
        });
      const profile = Object.fromEntries(
        ["username", "phone", "country", "postalCode"].map((k) => [
          k,
          clean(req.body.profile[k]),
        ]),
      );
      if (!validPostal(profile.country,profile.postalCode) || Object.values(profile).some((v) => !v || v.length > 100))
        return res
          .status(400)
          .json({ message: "Complete all contact details." });
      user = new User({
        ...profile,
        email,
        googleSubject: identity.sub,
        emailVerified: true,
        password: randomBytes(32).toString("hex"),
        customerId: await nextCustomerId(),
      });
      await saveContact(user, null, (key) => {
        user.phoneKey = key;
        return user.save();
      });
    }
    res.json({
      _id: user._id,
      email: user.email,
      username: user.username,
      role: "customer",
      isAdmin: false,
      token: generateToken(user._id, user.sessionVersion),
    });
  } catch (e) {
    if (!contactError(res, e))
      res.status(503).json({ message: "Unable to sign in. Please try again." });
  }
}

export const resetDigest = (email, code) =>
  createHmac("sha256", process.env.JWT_SECRET)
    .update(JSON.stringify(["kc-reset", email, code]))
    .digest("hex");
export async function requestReset(req, res) {
  const email = clean(req.body?.email).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
    return res.status(400).json({ message: "Enter a valid email address." });
  try {
    const mail = getEmailTransporter();
    const code = String(randomInt(100000, 1000000));
    const user = await User.findOneAndUpdate(
      {
        email,
        emailVerified: true,
        $or: [
          { resetSent: { $exists: false } },
          { resetSent: { $lt: new Date(Date.now() - 60000) } },
        ],
      },
      {
        $set: {
          resetDigest: resetDigest(email, code),
          resetSent: new Date(),
          resetAttempts: 0,
          resetExpires: new Date(Date.now() + 600000),
        },
      },
      { new: true },
    );
    res.json({
      message: "If this account is eligible, a code will arrive shortly.",
    });
    if (user)
      await mail.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: email,
        subject: "Reset your Khan’s Couture password",
        text: `Your password reset code is ${code}. It expires in 10 minutes. Never share this code. If you did not request it, ignore this email.`,
      });
  } catch {
    if (!res.headersSent)
      return res
        .status(503)
        .json({ message: "Password recovery is temporarily unavailable." });
    console.warn("Password reset delivery failed");
  }
}
export async function resetPassword(req, res) {
  const email = clean(req.body?.email).toLowerCase(),
    code = clean(req.body?.code),
    password = req.body?.password;
  const invalid = () =>
    res
      .status(400)
      .json({
        message: "Invalid or expired code. Request a new code if needed.",
      });
  if (!email || !/^\d{6}$/.test(code)) return invalid();
  if (
    !validPassword(password)
  )
    return res
      .status(400)
      .json({
        message:
          "Use at least 8 characters with uppercase, lowercase and a number, up to 72 bytes.",
      });
  try {
    const active = {
      email,
      emailVerified: true,
      resetExpires: { $gt: new Date() },
      resetAttempts: { $lt: 5 },
    };
    const digest = resetDigest(email, code);
    const miss = await User.updateOne(
      { ...active, resetDigest: { $ne: digest } },
      { $inc: { resetAttempts: 1 } },
    );
    if (miss.modifiedCount) return invalid();
    const hash = await bcrypt.hash(password, 10);
    const changed = await User.updateOne(
      { ...active, resetExpires: { $gt: new Date() }, resetDigest: digest },
      {
        $set: { password: hash },
        $inc: { sessionVersion: 1 },
        $unset: { resetDigest: 1, resetExpires: 1, resetAttempts: 1 },
      },
    );
    if (!changed.modifiedCount) return invalid();
    res.json({ message: "Password updated. Sign in with your new password." });
  } catch {
    res.status(503).json({ message: "Unable to reset password." });
  }
}
