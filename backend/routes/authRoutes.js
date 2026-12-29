import express from "express";
import {
  register,
  login,
  verifyEmail,
  resendVerificationEmail,
} from "../controllers/authController.js";

import protect from "../middleware/authMiddleware.js";
import { getProfile, editProfile } from "../controllers/customerAccount.js";
import {
  googleLogin,
  googleConfig,
  requestReset,
  resetPassword,
} from "../controllers/customerAccess.js";
import { rateLimit } from "express-rate-limit";
const router = express.Router();
const throttle = (limit) =>
  rateLimit({
    windowMs: 600000,
    limit,
    message: { message: "Please wait before trying again." },
  });
router.get("/google-config", googleConfig);
router.post("/google", throttle(20), googleLogin);
router.post("/forgot-password", throttle(6), requestReset);
router.post("/reset-password", throttle(15), resetPassword);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, editProfile);

router.post("/register", throttle(10), register);
router.post("/login", rateLimit({
  windowMs: 600000, limit: 15, skipSuccessfulRequests: true,
  message: {message: "Please wait before trying to sign in again."},
}), login);
router.post("/verify-email", throttle(12), verifyEmail);
router.post("/resend-verification", throttle(5), resendVerificationEmail);

export default router;
