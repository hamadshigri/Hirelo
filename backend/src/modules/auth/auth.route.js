import { Router } from "express";
import {
  register,
  login,
  logout,
  getCurrentUser,
  changePassword,
  verifyEmail,
  resendVerificationEmail,
  requestPasswordReset,
  resetPassword,
} from "./auth.controller.js";
import { validate } from "../../middlewares/validate.js";
import { authenticate } from "../../middlewares/auth.js";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

const router = Router();

const passwordSchema = z.string().min(8).refine((password) => Buffer.byteLength(password, "utf8") <= 72, "Password must be 72 UTF-8 bytes or fewer.");
const authSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: passwordSchema,
  }),
});
const emailOnlySchema = z.object({
  body: z.object({ email: z.string().email() }),
});
const tokenSchema = z.object({
  body: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/i) }),
});

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again in a few minutes." },
});

router.post("/register", authRateLimit, validate(authSchema), register);
router.post("/login", authRateLimit, validate(authSchema), login);
router.post("/verify-email", authRateLimit, validate(tokenSchema), verifyEmail);
router.post("/resend-verification", authRateLimit, validate(emailOnlySchema), resendVerificationEmail);
router.post("/forgot-password", authRateLimit, validate(emailOnlySchema), requestPasswordReset);
router.post("/reset-password", authRateLimit, validate(z.object({
  body: z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/i),
    password: passwordSchema,
  }),
})), resetPassword);
router.post("/logout", logout);
router.get("/me", authenticate, getCurrentUser);
router.post("/change-password", authRateLimit, authenticate, validate(z.object({
  body: z.object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
  }),
})), changePassword);

export default router;
