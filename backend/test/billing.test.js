import assert from "node:assert/strict";
import test from "node:test";
import { BILLING_PLANS, getBillingAccess } from "../src/modules/billing/billing.service.js";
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
