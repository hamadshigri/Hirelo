import express from "express";
import { z } from "zod";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { createBillingPortalSession, createCheckoutSession, getSubscriptionStatus, handleStripeWebhook } from "./billing.controller.js";

const router = express.Router();
const checkoutSchema = z.object({
  body: z.object({ plan: z.enum(["weekly", "monthly", "yearly"]) }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.post("/webhook", handleStripeWebhook);
router.get("/status", authenticate, getSubscriptionStatus);
router.post("/checkout", authenticate, validate(checkoutSchema), createCheckoutSession);
router.post("/portal", authenticate, createBillingPortalSession);

export default router;
