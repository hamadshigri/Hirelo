import assert from "node:assert/strict";
import test from "node:test";
import { BILLING_PLANS, getBillingAccess, schedulePlanAfterCurrentPeriod } from "../src/modules/billing/billing.service.js";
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

test("a canceled paid plan schedules the selected plan after the current period", async () => {
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const periodEnd = nowSeconds + 60 * 60;
  let scheduleUpdate;
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        id: "sub_weekly",
        status: "active",
        cancel_at_period_end: true,
        current_period_end: periodEnd,
        metadata: { plan: "weekly" },
        schedule: null,
      }),
    },
    prices: {
      list: async () => ({ data: [] }),
      create: async (params) => {
        assert.equal(params.lookup_key, "hirelo_monthly_v1");
        assert.equal(params.unit_amount, 1500);
        return { id: "price_monthly" };
      },
    },
    subscriptionSchedules: {
      create: async ({ from_subscription }) => {
        assert.equal(from_subscription, "sub_weekly");
        return {
          id: "sched_weekly",
          phases: [{
            start_date: nowSeconds - 60,
            end_date: periodEnd,
            items: [{ price: "price_weekly", quantity: 1 }],
          }],
        };
      },
      update: async (id, params) => {
        assert.equal(id, "sched_weekly");
        scheduleUpdate = params;
        return { id };
      },
    },
  };

  const result = await schedulePlanAfterCurrentPeriod(stripe, {
    subscriptionId: "sub_weekly",
    userId: "user-1",
    currentPlan: "weekly",
    planKey: "monthly",
    now,
  });

  assert.equal(result.scheduleId, "sched_weekly");
  assert.equal(result.startsAt.getTime(), periodEnd * 1000);
  assert.equal(scheduleUpdate.end_behavior, "release");
  assert.equal(scheduleUpdate.proration_behavior, "none");
  assert.equal(scheduleUpdate.phases[0].items[0].price, "price_weekly");
  assert.equal(scheduleUpdate.phases[1].start_date, periodEnd);
  assert.deepEqual(scheduleUpdate.phases[1].duration, { interval: "month", interval_count: 1 });
  assert.equal(scheduleUpdate.phases[1].items[0].price, "price_monthly");
  assert.equal(scheduleUpdate.phases[1].metadata.plan, "monthly");
});

test("plan scheduling is rejected when the current paid plan is not ending", async () => {
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        status: "active",
        cancel_at_period_end: false,
        current_period_end: Math.floor(now.getTime() / 1000) + 60,
        schedule: null,
      }),
    },
  };

  await assert.rejects(
    schedulePlanAfterCurrentPeriod(stripe, {
      subscriptionId: "sub_weekly",
      userId: "user-1",
      planKey: "monthly",
      now,
    }),
    { statusCode: 409 }
  );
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
