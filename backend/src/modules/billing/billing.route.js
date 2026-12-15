import express from "express";
import { z } from "zod";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { changeSubscriptionPlan, createBillingPortalSession, createCheckoutSession, getSubscriptionStatus, handleStripeWebhook } from "./billing.controller.js";

const router = express.Router();
const checkoutSchema = z.object({
  body: z.object({ plan: z.enum(["weekly", "monthly", "yearly"]) }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});
const changePlanSchema = z.object({
  body: z.object({ plan: z.enum(["weekly", "monthly", "yearly"]) }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.post("/webhook", handleStripeWebhook);
router.get("/status", authenticate, getSubscriptionStatus);
router.post("/checkout", authenticate, validate(checkoutSchema), createCheckoutSession);
router.post("/change-plan", authenticate, validate(changePlanSchema), changeSubscriptionPlan);
router.post("/portal", authenticate, createBillingPortalSession);

export default router;
