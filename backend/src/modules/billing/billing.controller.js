import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { User } from "../users/user.model.js";
import {
  BILLING_PLANS,
  getBillingAccess,
  getBillingUser,
  getFrontendOrigin,
  getStripeClient,
  changeSubscriptionPlanImmediately,
  syncStripeSubscription,
} from "./billing.service.js";

export const getSubscriptionStatus = asyncHandler(async (req, res) => {
  const user = await getBillingUser(req.user._id);
  res.status(200).json({
    success: true,
    data: { billing: getBillingAccess(user) },
    message: "Billing status retrieved.",
  });
});

export const createCheckoutSession = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user || !user.isActive) throw new ApiError(401, "Account is unavailable.");
  if (user.billing?.stripeSubscriptionId && ["active", "trialing", "past_due", "unpaid"].includes(user.billing.subscriptionStatus)) {
    throw new ApiError(409, "You already have a subscription. Manage it from the billing page.");
  }

  const plan = BILLING_PLANS[req.body.plan];
  if (!plan) throw new ApiError(400, "Choose a valid subscription plan.");
  const userId = String(user._id);
  const frontendOrigin = getFrontendOrigin();
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{
      price_data: {
        currency: "usd",
        product_data: { name: plan.name },
        unit_amount: plan.amount,
        recurring: { interval: plan.interval },
      },
      quantity: 1,
    }],
    success_url: `${frontendOrigin}/pricing?checkout=success`,
    cancel_url: `${frontendOrigin}/pricing?checkout=cancelled`,
    client_reference_id: userId,
    metadata: { userId, plan: req.body.plan },
    subscription_data: { metadata: { userId, plan: req.body.plan } },
    ...(user.billing?.stripeCustomerId
      ? { customer: user.billing.stripeCustomerId }
      : { customer_email: user.email }),
  });
  if (!session.url) throw new ApiError(502, "Stripe did not return a checkout URL.");

  res.status(200).json({ success: true, data: { url: session.url }, message: "Checkout session created." });
});

export const changeSubscriptionPlan = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user || !user.isActive) throw new ApiError(401, "Account is unavailable.");
  const billing = user.billing || {};
  if (!billing.stripeSubscriptionId) throw new ApiError(409, "No active Stripe subscription is linked to this account.");

  const result = await changeSubscriptionPlanImmediately(getStripeClient(), {
    subscriptionId: billing.stripeSubscriptionId,
    userId: user._id,
    planKey: req.body.plan,
    currentPlan: billing.plan,
  });
  await syncStripeSubscription(result.subscription, Math.floor(Date.now() / 1000));
  await User.updateOne(
    { _id: user._id, "billing.stripeSubscriptionId": billing.stripeSubscriptionId },
    { $unset: { "billing.pendingPlan": "", "billing.pendingPlanStartsAt": "" } }
  );
  const updatedUser = await User.findById(user._id);
  if (!updatedUser) throw new ApiError(404, "Account not found.");

  res.status(200).json({
    success: true,
    data: { billing: getBillingAccess(updatedUser) },
    message: result.resumed
      ? "Your existing plan is active again and will renew on its current billing date."
      : result.unchanged
        ? "You are already on this plan."
        : "Your new plan is active now. Stripe applied the prorated credit for unused time and charged the adjusted amount.",
  });
});

export const createBillingPortalSession = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user || !user.isActive) throw new ApiError(401, "Account is unavailable.");
  if (!user.billing?.stripeCustomerId) throw new ApiError(400, "No Stripe billing account is linked yet.");

  const session = await getStripeClient().billingPortal.sessions.create({
    customer: user.billing.stripeCustomerId,
    return_url: `${getFrontendOrigin()}/pricing`,
  });
  res.status(200).json({ success: true, data: { url: session.url }, message: "Billing portal session created." });
});

export const handleStripeWebhook = asyncHandler(async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) throw new ApiError(503, "Stripe webhook signing is not configured.");

  const stripe = getStripeClient();
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.get("stripe-signature"),
      webhookSecret
    );
  } catch {
    throw new ApiError(400, "Invalid Stripe webhook signature.");
  }

  if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    await syncStripeSubscription(event.data.object, event.created, { ignoreMissingUser: true });
  }

  res.status(200).json({ received: true });
});
