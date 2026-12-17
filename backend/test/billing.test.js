import assert from "node:assert/strict";
import test from "node:test";
import { BILLING_PLANS, cancelAccountSubscriptionsImmediately, cancelSubscriptionImmediately, changeSubscriptionPlanImmediately, getBillingAccess, getStripeCurrentPeriodEnd } from "../src/modules/billing/billing.service.js";
import { filterAlertsForEntitledUsers } from "../src/modules/alerts/services/alertMatching.service.js";

const now = new Date("2026-12-14T12:00:00.000Z");

test("the trial grants access only until its recorded expiry", () => {
  const activeTrial = getBillingAccess({
    role: "user",
    billing: { trialEndsAt: new Date(now.getTime() + 60_000), subscriptionStatus: "none" },
  }, now);
  const expiredTrial = getBillingAccess({
    role: "user",
    billing: { trialEndsAt: now, subscriptionStatus: "none" },
  }, now);

  assert.equal(activeTrial.hasJobAccess, true);
  assert.equal(activeTrial.isTrialing, true);
  assert.equal(expiredTrial.hasJobAccess, false);
  assert.equal(expiredTrial.status, "expired");
});

test("an active paid plan grants access through its current period only", () => {
  const active = getBillingAccess({
    role: "user",
    billing: {
      subscriptionStatus: "active",
      currentPeriodEnd: new Date(now.getTime() + 60_000),
      cancelAtPeriodEnd: true,
    },
  }, now);
  const expired = getBillingAccess({
    role: "user",
    billing: { subscriptionStatus: "active", currentPeriodEnd: now },
  }, now);

  assert.equal(active.hasJobAccess, true);
  assert.equal(active.hasPaidSubscription, true);
  assert.equal(active.cancelAtPeriodEnd, true);
  assert.equal(expired.hasJobAccess, false);
});

test("an active paid subscription ends free-trial access immediately", () => {
  const paidUser = getBillingAccess({
    role: "user",
    billing: {
      stripeCustomerId: "cus_paid",
      stripeSubscriptionId: "sub_paid",
      subscriptionStatus: "active",
      currentPeriodEnd: new Date(now.getTime() + 60_000),
      trialStartedAt: new Date(now.getTime() - 60_000),
      trialEndsAt: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
    },
  }, now);

  assert.equal(paidUser.hasJobAccess, true);
  assert.equal(paidUser.hasPaidSubscription, true);
  assert.equal(paidUser.isTrialing, false);
  assert.equal(paidUser.status, "active");
});

test("the three recurring plans use the requested USD prices and intervals", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(BILLING_PLANS).map(([key, plan]) => [key, [plan.amount, plan.interval]])),
    { weekly: [500, "week"], monthly: [1500, "month"], yearly: [15000, "year"] }
  );
});

test("Stripe billing period end falls back to the subscription item for current API versions", () => {
  const itemPeriodEnd = Math.floor(now.getTime() / 1000) + 60;
  assert.equal(getStripeCurrentPeriodEnd({
    items: { data: [{ current_period_end: itemPeriodEnd }] },
  }), itemPeriodEnd);
  assert.equal(getStripeCurrentPeriodEnd({
    current_period_end: itemPeriodEnd + 60,
    items: { data: [{ current_period_end: itemPeriodEnd }] },
  }), itemPeriodEnd + 60);
});

test("account deletion releases a scheduled subscription and cancels it immediately", async () => {
  const calls = [];
  const stripe = {
    subscriptions: {
      retrieve: async (id, options) => {
        assert.equal(id, "sub_active");
        assert.deepEqual(options, { expand: ["schedule"] });
        return { id, status: "active", schedule: { id: "sched_active", status: "active" } };
      },
      cancel: async (id) => {
        calls.push(["cancel", id]);
        return { id, status: "canceled" };
      },
    },
    subscriptionSchedules: {
      release: async (id) => calls.push(["release", id]),
    },
  };

  const result = await cancelSubscriptionImmediately(stripe, "sub_active");

  assert.deepEqual(calls, [["release", "sched_active"], ["cancel", "sub_active"]]);
  assert.equal(result.subscription.status, "canceled");
  assert.equal(result.canceled, true);
});

test("account deletion does not cancel a subscription already canceled in Stripe", async () => {
  let cancelCalls = 0;
  const stripe = {
    subscriptions: {
      retrieve: async () => ({ id: "sub_canceled", status: "canceled", schedule: null }),
      cancel: async () => { cancelCalls += 1; },
    },
  };

  const result = await cancelSubscriptionImmediately(stripe, "sub_canceled");

  assert.equal(cancelCalls, 0);
  assert.equal(result.canceled, false);
});

test("account deletion finds and cancels subscriptions by customer when no subscription ID is stored", async () => {
  const calls = [];
  const stripe = {
    subscriptions: {
      list: async (params) => {
        assert.deepEqual(params, { customer: "cus_1", status: "all", limit: 100 });
        return {
          data: [{ id: "sub_customer", status: "active" }, { id: "sub_old", status: "canceled" }],
          has_more: false,
        };
      },
      retrieve: async (id) => ({ id, status: "active", schedule: null }),
      cancel: async (id) => {
        calls.push(id);
        return { id, status: "canceled" };
      },
    },
  };

  await cancelAccountSubscriptionsImmediately(stripe, { customerId: "cus_1" });

  assert.deepEqual(calls, ["sub_customer"]);
});

test("a canceled paid plan changes immediately with prorated billing", async () => {
  let subscriptionUpdate;
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        id: "sub_weekly",
        status: "active",
        cancel_at_period_end: true,
        metadata: { plan: "weekly" },
        schedule: null,
        items: { data: [{ id: "si_weekly", quantity: 1, current_period_end: Math.floor(now.getTime() / 1000) + 60 * 60 }] },
      }),
      update: async (id, params) => {
        assert.equal(id, "sub_weekly");
        subscriptionUpdate = params;
        return {
          id,
          customer: "cus_1",
          status: "active",
          current_period_end: Math.floor(now.getTime() / 1000) + 60 * 60,
          cancel_at_period_end: false,
          schedule: null,
          metadata: params.metadata,
        };
      },
    },
    prices: {
      list: async () => ({ data: [] }),
      create: async (params) => {
        assert.equal(params.lookup_key, "hirelo_monthly_v1");
        assert.equal(params.unit_amount, 1500);
        return { id: "price_monthly" };
      },
    },
  };

  const result = await changeSubscriptionPlanImmediately(stripe, {
    subscriptionId: "sub_weekly",
    userId: "user-1",
    currentPlan: "weekly",
    planKey: "monthly",
    now,
  });

  assert.equal(result.resumed, false);
  assert.equal(subscriptionUpdate.cancel_at_period_end, false);
  assert.deepEqual(subscriptionUpdate.billing_cycle_anchor, { type: "now" });
  assert.equal(subscriptionUpdate.proration_behavior, "always_invoice");
  assert.equal(subscriptionUpdate.payment_behavior, "error_if_incomplete");
  assert.deepEqual(subscriptionUpdate.items, [{ id: "si_weekly", price: "price_monthly" }]);
  assert.equal(subscriptionUpdate.metadata.plan, "monthly");
});

test("resuming the same canceled plan does not charge for a new period immediately", async () => {
  let subscriptionUpdate;
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        id: "sub_weekly",
        status: "active",
        cancel_at_period_end: true,
        schedule: null,
        metadata: { plan: "weekly" },
        items: { data: [{ id: "si_weekly", quantity: 1, current_period_end: Math.floor(now.getTime() / 1000) + 60 }] },
      }),
      update: async (_id, params) => {
        subscriptionUpdate = params;
        return { id: "sub_weekly" };
      },
    },
  };

  const result = await changeSubscriptionPlanImmediately(stripe, {
    subscriptionId: "sub_weekly",
    userId: "user-1",
    currentPlan: "weekly",
    planKey: "weekly",
    now,
  });

  assert.equal(result.resumed, true);
  assert.equal(subscriptionUpdate.cancel_at_period_end, false);
  assert.equal(subscriptionUpdate.billing_cycle_anchor, undefined);
  assert.equal(subscriptionUpdate.items, undefined);
});

test("an active subscription can switch plans even when cancellation is not scheduled", async () => {
  let subscriptionUpdate;
  const updatedSubscriptionIds = [];
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        id: "sub_weekly",
        status: "active",
        cancel_at_period_end: false,
        schedule: null,
        metadata: { plan: "weekly" },
        items: { data: [{ id: "si_weekly", quantity: 1, current_period_end: Math.floor(now.getTime() / 1000) + 60 }] },
      }),
      update: async (id, params) => {
        updatedSubscriptionIds.push(id);
        subscriptionUpdate = params;
        return { id: "sub_weekly", customer: "cus_1", status: "active", metadata: params.metadata };
      },
    },
    prices: {
      list: async () => ({ data: [{ id: "price_monthly" }] }),
    },
  };

  const result = await changeSubscriptionPlanImmediately(stripe, {
    subscriptionId: "sub_weekly",
    userId: "user-1",
    currentPlan: "weekly",
    planKey: "monthly",
    now,
  });

  assert.equal(result.resumed, false);
  assert.deepEqual(updatedSubscriptionIds, ["sub_weekly"]);
  assert.deepEqual(subscriptionUpdate.items, [{ id: "si_weekly", price: "price_monthly" }]);
  assert.deepEqual(subscriptionUpdate.billing_cycle_anchor, { type: "now" });
  assert.equal(subscriptionUpdate.proration_behavior, "always_invoice");
  assert.equal(subscriptionUpdate.payment_behavior, "error_if_incomplete");
  assert.equal(subscriptionUpdate.metadata.plan, "monthly");
});

test("job alerts are sent only to users with current job access", () => {
  const alerts = [
    { user: "trial-user" },
    { user: "expired-user" },
  ];
  const users = [
    { _id: "trial-user", role: "user", billing: { trialEndsAt: new Date(now.getTime() + 60_000) } },
    { _id: "expired-user", role: "user", billing: { trialEndsAt: now } },
  ];

  assert.deepEqual(filterAlertsForEntitledUsers(alerts, users, now), [alerts[0]]);
});
