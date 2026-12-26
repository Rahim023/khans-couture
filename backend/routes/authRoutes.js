import express from "express";
import { register, login, verifyEmail, resendVerificationEmail } from "../controllers/authController.js";

import protect from "../middleware/authMiddleware.js";
import {getProfile,editProfile} from "../controllers/customerAccount.js";
const router = express.Router();
router.get("/profile",protect,getProfile)
router.put("/profile",protect,editProfile)

router.post("/register", register);
router.post("/login", login);
router.post("/verify-email", verifyEmail);
router.post("/resend-verification", resendVerificationEmail);

export default router;
