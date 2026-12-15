import assert from "node:assert/strict";
import test from "node:test";
import { BILLING_PLANS, changeSubscriptionPlanImmediately, getBillingAccess, getStripeCurrentPeriodEnd } from "../src/modules/billing/billing.service.js";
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
      update: async (_id, params) => {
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
  assert.deepEqual(subscriptionUpdate.billing_cycle_anchor, { type: "now" });
  assert.equal(subscriptionUpdate.proration_behavior, "always_invoice");
  assert.equal(subscriptionUpdate.items[0].price, "price_monthly");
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
