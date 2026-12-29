// backend/middleware/authMiddleware.js
import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  const token = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || "")?.[1];
  if (!token) return res.status(401).json({ message: "Please sign in." });

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ message: "Token invalid or expired" });
  }
  if (typeof decoded?.id !== "string" || !decoded.id)
    return res.status(401).json({ message: "Please sign in again." });

  try {
    req.user = await User.findById(decoded.id).select("-password -emailVerificationCode -emailVerificationExpires");
  } catch (error) {
    if (error.name === "CastError") return res.status(401).json({ message: "Please sign in again." });
    // The client clears its session on 401. A database interruption should be retryable.
    return res.status(503).json({ message: "Account temporarily unavailable. Please try again." });
  }
  if (!req.user || (decoded.version ?? 0) !== (req.user.sessionVersion ?? 0))
    return res.status(401).json({message:"Please sign in again."});
  return next();
};

export const requireAdmin = (req, res, next) => {
  const adminEmails = String(process.env.ADMIN_EMAILS || "")
    .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  const isVerified = req.user?.emailVerified !== false;
  const isAdmin = req.user?.role === "admin" ||
    (isVerified && req.user?.email && adminEmails.includes(String(req.user.email).toLowerCase()));
  if (!isAdmin) return res.status(403).json({ message: "Admin access required" });
  next();
};
export default protect;
