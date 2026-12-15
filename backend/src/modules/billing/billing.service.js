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
    pendingPlan: billing.pendingPlan || null,
    pendingPlanStartsAt: billing.pendingPlanStartsAt || null,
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
    "billing.stripeSubscriptionScheduleId": typeof subscription.schedule === "string"
      ? subscription.schedule
      : subscription.schedule?.id || null,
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
    return;
  }

  if (plan && user.billing?.pendingPlan === plan) {
    await User.updateOne(
      { _id: user._id, "billing.pendingPlan": plan },
      {
        $unset: {
          "billing.pendingPlan": "",
          "billing.pendingPlanStartsAt": "",
        },
      }
    );
  }
}

async function getStripePlanPrice(stripe, planKey) {
  const plan = BILLING_PLANS[planKey];
  if (!plan) throw new ApiError(400, "Choose a valid subscription plan.");

  const lookupKey = `hirelo_${planKey}_v1`;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  if (existing.data[0]) return existing.data[0];

  return stripe.prices.create(
    {
      currency: "usd",
      unit_amount: plan.amount,
      recurring: { interval: plan.interval },
      product_data: { name: plan.name },
      lookup_key: lookupKey,
    },
    { idempotencyKey: `hirelo-plan-price-${planKey}-v1` }
  );
}

export async function schedulePlanAfterCurrentPeriod(stripe, {
  subscriptionId,
  userId,
  planKey,
  currentPlan,
  now = new Date(),
}) {
  const plan = BILLING_PLANS[planKey];
  if (!plan) throw new ApiError(400, "Choose a valid subscription plan.");

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["schedule"] });
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const periodEnd = subscription.current_period_end;
  if (!["active", "trialing"].includes(subscription.status)
    || !periodEnd
    || periodEnd <= nowSeconds
    || (!subscription.cancel_at_period_end && !subscription.schedule)) {
    throw new ApiError(409, "A plan can only be scheduled while a paid period is active and ending.");
  }

  const newPrice = await getStripePlanPrice(stripe, planKey);
  const scheduleReference = subscription.schedule;
  const schedule = scheduleReference
    ? typeof scheduleReference === "string"
      ? await stripe.subscriptionSchedules.retrieve(scheduleReference)
      : scheduleReference
    : await stripe.subscriptionSchedules.create({ from_subscription: subscription.id });
  const currentPhase = schedule.phases.find((phase) =>
    phase.start_date <= nowSeconds && phase.end_date >= nowSeconds
  ) || schedule.phases.find((phase) => phase.end_date === periodEnd);
  if (!currentPhase || !currentPhase.items?.length) {
    throw new ApiError(409, "Stripe could not find the active subscription period to schedule a plan change.");
  }

  const metadataPlan = currentPlan || subscription.metadata?.plan;
  const currentMetadata = { userId: String(userId) };
  if (metadataPlan && Object.hasOwn(BILLING_PLANS, metadataPlan)) currentMetadata.plan = metadataPlan;
  const updatedSchedule = await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: "release",
    proration_behavior: "none",
    phases: [
      {
        start_date: currentPhase.start_date,
        end_date: periodEnd,
        items: currentPhase.items.map((item) => ({
          price: typeof item.price === "string" ? item.price : item.price.id,
          quantity: item.quantity || 1,
        })),
        metadata: currentMetadata,
        proration_behavior: "none",
      },
      {
        start_date: periodEnd,
        duration: { interval: plan.interval, interval_count: 1 },
        items: [{ price: newPrice.id, quantity: 1 }],
        metadata: { userId: String(userId), plan: planKey },
        proration_behavior: "none",
      },
    ],
  });

  return { scheduleId: updatedSchedule.id, startsAt: new Date(periodEnd * 1000) };
}
