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

export function getStripeCurrentPeriodEnd(subscription) {
  const periodEnd = subscription.current_period_end
    ?? subscription.items?.data?.[0]?.current_period_end;
  return Number.isFinite(periodEnd) && periodEnd > 0 ? periodEnd : null;
}

export async function cancelSubscriptionImmediately(stripe, subscriptionId) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["schedule"] });
  if (["canceled", "incomplete_expired"].includes(subscription.status)) {
    return { subscription, canceled: false };
  }

  const schedule = subscription.schedule;
  const scheduleId = typeof schedule === "string" ? schedule : schedule?.id;
  if (scheduleId && (!schedule?.status || schedule.status === "active" || schedule.status === "not_started")) {
    await stripe.subscriptionSchedules.release(scheduleId);
  }

  const canceledSubscription = await stripe.subscriptions.cancel(subscriptionId);
  return { subscription: canceledSubscription, canceled: true };
}

export async function cancelAccountSubscriptionsImmediately(stripe, { subscriptionId, customerId }) {
  const subscriptionIds = new Set(subscriptionId ? [subscriptionId] : []);
  let startingAfter;

  if (customerId) {
    let hasMore = true;
    while (hasMore) {
      const page = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const subscription of page.data) {
        if (!["canceled", "incomplete_expired"].includes(subscription.status)) {
          subscriptionIds.add(subscription.id);
        }
      }
      hasMore = page.has_more;
      startingAfter = page.data.at(-1)?.id;
      if (hasMore && !startingAfter) {
        throw new ApiError(502, "Stripe returned an incomplete subscription list.");
      }
    }
  }

  for (const id of subscriptionIds) {
    await cancelSubscriptionImmediately(stripe, id);
  }
}

export async function syncStripeSubscription(subscription, eventCreatedAt, { ignoreMissingUser = false } = {}) {
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  const userId = subscription.metadata?.userId;
  const plan = Object.hasOwn(BILLING_PLANS, subscription.metadata?.plan) ? subscription.metadata.plan : undefined;
  const periodEnd = getStripeCurrentPeriodEnd(subscription);
  const currentPeriodEnd = periodEnd
    ? new Date(periodEnd * 1000)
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
    if (!exists && ignoreMissingUser) return;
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

export async function changeSubscriptionPlanImmediately(stripe, {
  subscriptionId,
  userId,
  planKey,
  currentPlan,
  now = new Date(),
}) {
  if (!BILLING_PLANS[planKey]) throw new ApiError(400, "Choose a valid subscription plan.");
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["schedule", "items.data.price"],
  });
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const periodEnd = getStripeCurrentPeriodEnd(subscription);
  if (!["active", "trialing"].includes(subscription.status)
    || !periodEnd
    || periodEnd <= nowSeconds) {
    throw new ApiError(409, "A plan can only be changed while a paid subscription is active.");
  }

  const subscriptionItem = subscription.items?.data?.[0];
  if (!subscriptionItem) {
    throw new ApiError(409, "Stripe could not find an active item on this subscription.");
  }

  const existingPlan = currentPlan || subscription.metadata?.plan;
  const resumed = existingPlan === planKey && Boolean(subscription.cancel_at_period_end || subscription.schedule);
  const unchanged = existingPlan === planKey && !resumed;
  const newPrice = resumed || unchanged ? null : await getStripePlanPrice(stripe, planKey);
  const scheduleReference = subscription.schedule;
  let releasedSchedule = false;
  if (scheduleReference) {
    const scheduleId = typeof scheduleReference === "string" ? scheduleReference : scheduleReference.id;
    await stripe.subscriptionSchedules.release(scheduleId);
    releasedSchedule = true;
  }

  const metadata = { ...subscription.metadata, userId: String(userId), plan: planKey };
  try {
    const updatedSubscription = await stripe.subscriptions.update(
      subscription.id,
      resumed || unchanged
        ? { ...(resumed ? { cancel_at_period_end: false } : {}), metadata }
        : {
          items: [{ id: subscriptionItem.id, price: newPrice.id }],
          cancel_at_period_end: false,
          billing_cycle_anchor: { type: "now" },
          proration_behavior: "always_invoice",
          payment_behavior: "error_if_incomplete",
          metadata,
        }
    );
    return { subscription: updatedSubscription, resumed, unchanged };
  } catch (error) {
    if (!releasedSchedule) throw error;
    try {
      const restoredSubscription = await stripe.subscriptions.update(subscription.id, {
        cancel_at_period_end: true,
      });
      await syncStripeSubscription(restoredSubscription, Math.floor(Date.now() / 1000));
      await User.updateOne(
        { _id: userId, "billing.stripeSubscriptionId": subscription.id },
        { $unset: { "billing.pendingPlan": "", "billing.pendingPlanStartsAt": "" } }
      );
    } catch {
      throw new ApiError(502, "Plan change failed and the previous cancellation could not be restored. Contact support.");
    }
    throw error;
  }
}
