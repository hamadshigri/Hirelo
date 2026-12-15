import Stripe from "stripe";
import { ApiError } from "../../utils/ApiError.js";
import { User } from "../users/user.model.js";

export const TRIAL_DURATION_MS = 3 * 24 * 60 * 60 * 1000;

export const BILLING_PLANS = Object.freeze({
  weekly: Object.freeze({ name: "Hirelo Weekly", amount: 500, interval: "week" }),
  monthly: Object.freeze({ name: "Hirelo Monthly", amount: 1500, interval: "month" }),
  yearly: Object.freeze({ name: "Hirelo Yearly", amount: 15000, interval: "year" }),
});

const activeSubscriptionStatuses = new Set(["active", "trialing"]);
let stripeClient;
let stripeClientKey;

export function getBillingAccess(user, now = new Date()) {
  const billing = user?.billing || {};
  const periodEnd = billing.currentPeriodEnd ? new Date(billing.currentPeriodEnd) : null;
  const paidAccess = activeSubscriptionStatuses.has(billing.subscriptionStatus)
    && (!periodEnd || periodEnd > now);
  const trialEnd = billing.trialEndsAt ? new Date(billing.trialEndsAt) : null;
  const trialAccess = !billing.stripeCustomerId
    && !billing.stripeSubscriptionId
    && Boolean(trialEnd && trialEnd > now);
  const isAdmin = user?.role === "admin";

  return {
    hasJobAccess: isAdmin || paidAccess || trialAccess,
    hasPaidSubscription: paidAccess,
    isTrialing: !isAdmin && !paidAccess && trialAccess,
    status: isAdmin ? "admin" : paidAccess ? billing.subscriptionStatus : trialAccess ? "trial" : billing.subscriptionStatus && billing.subscriptionStatus !== "none" ? billing.subscriptionStatus : "expired",
    plan: billing.plan || null,
    trialStartedAt: billing.trialStartedAt || null,
    trialEndsAt: billing.trialEndsAt || null,
    currentPeriodEnd: billing.currentPeriodEnd || null,
    accessEndsAt: paidAccess ? billing.currentPeriodEnd || null : trialAccess ? billing.trialEndsAt : null,
    cancelAtPeriodEnd: Boolean(billing.cancelAtPeriodEnd),
    canManageBilling: Boolean(billing.stripeCustomerId),
  };
}

export async function getBillingUser(userId) {
  let user = await User.findById(userId);
  if (!user) throw new ApiError(404, "Account not found.");

  const billing = user.billing || {};
  if (!billing.trialStartedAt && !billing.stripeCustomerId && !billing.stripeSubscriptionId && user.role !== "admin") {
    const trialStartedAt = new Date();
    await User.updateOne(
      {
        _id: user._id,
        "billing.trialStartedAt": { $exists: false },
        "billing.stripeCustomerId": { $exists: false },
        "billing.stripeSubscriptionId": { $exists: false },
      },
      {
        $set: {
          "billing.trialStartedAt": trialStartedAt,
          "billing.trialEndsAt": new Date(trialStartedAt.getTime() + TRIAL_DURATION_MS),
          "billing.subscriptionStatus": "none",
        },
      }
    );
    user = await User.findById(user._id);
    if (!user) throw new ApiError(404, "Account not found.");
  }

  return user;
}

export function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new ApiError(503, "Online payments are not configured.");
  if (!stripeClient || stripeClientKey !== secretKey) {
    stripeClient = new Stripe(secretKey);
    stripeClientKey = secretKey;
  }
  return stripeClient;
}

export function getFrontendOrigin() {
  return (process.env.FRONTEND_URL || "http://localhost:3000").split(",")[0].trim();
}

export async function syncStripeSubscription(subscription, eventCreatedAt) {
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  const userId = subscription.metadata?.userId;
  const plan = Object.hasOwn(BILLING_PLANS, subscription.metadata?.plan) ? subscription.metadata.plan : undefined;
  const currentPeriodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000)
    : null;
  const eventTime = new Date(eventCreatedAt * 1000);
  if (!customerId) {
    throw new ApiError(400, "Stripe subscription is missing Hirelo account information.");
  }
  const filter = userId ? { _id: userId } : { "billing.stripeCustomerId": customerId };

  const updates = {
    "billing.stripeCustomerId": customerId,
    "billing.stripeSubscriptionId": subscription.id,
    "billing.subscriptionStatus": subscription.status,
    "billing.currentPeriodEnd": currentPeriodEnd,
    "billing.cancelAtPeriodEnd": Boolean(subscription.cancel_at_period_end),
    "billing.lastStripeEventAt": eventTime,
  };
  if (plan) updates["billing.plan"] = plan;

  const user = await User.findOneAndUpdate(
    {
      ...filter,
      $or: [
        { "billing.lastStripeEventAt": { $exists: false } },
        { "billing.lastStripeEventAt": { $lte: eventTime } },
      ],
    },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!user) {
    const exists = await User.exists(filter);
    if (!exists) throw new ApiError(404, "Stripe subscription account was not found.");
  }
}
