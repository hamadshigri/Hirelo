import { Router } from "express";
import { register, login, logout, getCurrentUser, changePassword } from "./auth.controller.js";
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

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again in a few minutes." },
});

router.post("/register", authRateLimit, validate(authSchema), register);
router.post("/login", authRateLimit, validate(authSchema), login);
router.post("/logout", logout);
router.get("/me", authenticate, getCurrentUser);
router.post("/change-password", authRateLimit, authenticate, validate(z.object({
  body: z.object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
  }),
})), changePassword);

export default router;
