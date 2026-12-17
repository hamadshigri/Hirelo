"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Check, CreditCard, ExternalLink, LoaderCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { PolicyFooter } from "@/components/legal/PolicyLayout";

const plans = [
  { key: "weekly", name: "1 Week", price: "$5", term: "per week", description: "Flexible access while you search." },
  { key: "monthly", name: "1 Month", price: "$15", term: "per month", description: "A full month to explore your next move.", featured: true },
  { key: "yearly", name: "1 Year", price: "$150", term: "per year", description: "Best value for a longer search." },
];

export default function PricingPage() {
  const { user, loading: authLoading } = useAuth();
  const [billing, setBilling] = useState(null);
  const [billingUserId, setBillingUserId] = useState("");
  const [busyPlan, setBusyPlan] = useState("");
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const statusLoading = authLoading || Boolean(user && billingUserId !== user._id && !error);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) return undefined;
    let active = true;
    let retryTimer;
    let attempts = 0;
    const checkoutResult = new URLSearchParams(window.location.search).get("checkout");
    const checkoutSucceeded = checkoutResult === "success";

    const loadStatus = async () => {
      try {
        const response = await api.get("/api/billing/status");
        if (!active) return;
        const nextBilling = response.data.data.billing;
        setBilling(nextBilling);
        setBillingUserId(user._id);
        if (checkoutResult === "cancelled") setNotice("Checkout was cancelled. You have not been charged.");
        if (checkoutSucceeded && !nextBilling.hasPaidSubscription && attempts < 8) {
          attempts += 1;
          retryTimer = window.setTimeout(loadStatus, 1500);
        } else if (checkoutSucceeded) {
          setNotice(nextBilling.hasPaidSubscription
            ? "Your subscription is active. Job listings are unlocked."
            : "Your payment is being confirmed. Refresh this page in a moment if access has not updated.");
        }
      } catch (requestError) {
        if (active) setError(requestError.message || "Could not load billing status.");
      }
    };

    loadStatus();
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
    };
  }, [authLoading, user]);

  const startCheckout = async (plan) => {
    if (!user) return;
    setBusyPlan(plan);
    setError("");
    try {
      const response = await api.post("/api/billing/checkout", { plan });
      const checkoutUrl = response.data.data.url;
      if (!checkoutUrl) throw new Error("Stripe did not return a checkout link.");
      window.location.assign(checkoutUrl);
    } catch (requestError) {
      setError(requestError.message || "Could not start checkout.");
      setBusyPlan("");
    }
  };

  const changePlanImmediately = async (plan) => {
    if (!user) return;
    const selectedPlan = plans.find((item) => item.key === plan);
    const currentPlanName = plans.find((item) => item.key === billing?.plan)?.name || billing?.plan || "your current plan";
    const confirmed = window.confirm(
      `Switch from ${currentPlanName} to ${selectedPlan?.name || plan} now?\n\nYour current recurring plan will be replaced immediately. Stripe will apply any unused-time credit to this plan change and charge any remaining amount now. If the credit exceeds today's charge, Stripe may apply the remainder to later invoices. Future renewals will use only the new plan.`
    );
    if (!confirmed) return;

    setBusyPlan(plan);
    setError("");
    try {
      const response = await api.post("/api/billing/change-plan", { plan });
      setBilling(response.data.data.billing);
      setBillingUserId(user._id);
      setNotice(response.data.message || "Your plan has been changed.");
    } catch (requestError) {
      setError(requestError.message || "Could not change your plan.");
    } finally {
      setBusyPlan("");
    }
  };

  const openBillingPortal = async () => {
    setPortalLoading(true);
    setError("");
    try {
      const response = await api.post("/api/billing/portal");
      const portalUrl = response.data.data.url;
      if (!portalUrl) throw new Error("Stripe did not return a billing portal link.");
      window.location.assign(portalUrl);
    } catch (requestError) {
      setError(requestError.message || "Could not open billing management.");
      setPortalLoading(false);
    }
  };

  const accessEndsAt = billing?.accessEndsAt ? new Date(billing.accessEndsAt).toLocaleDateString() : "";
  const pendingPlanStartsAt = billing?.pendingPlanStartsAt
    ? new Date(billing.pendingPlanStartsAt).toLocaleDateString()
    : "";
  const canChangePlan = Boolean(billing?.hasPaidSubscription);

  return (
    <main className="min-h-screen bg-[#f7f8fc] px-5 py-8 text-slate-950 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Hirelo home">
            <Image src="/hirelo-logo.png" alt="Hirelo — Find, Apply, Get Hired" width={2048} height={704} className="h-11 w-[138px] object-contain object-left" priority />
          </Link>
          <Link href={user ? "/dashboard" : "/"} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-700">
            <ArrowLeft className="h-4 w-4" /> {user ? "Back to dashboard" : "Back to Hirelo"}
          </Link>
        </header>

        <section className="mx-auto max-w-3xl py-14 text-center sm:py-20">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-600">Simple pricing</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">Find the plan that fits your search.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600">
            Start with 3 days of full access, free. No card is required and your trial will not automatically charge you.
            Pick a recurring plan whenever you are ready.
          </p>
          {!user && !authLoading && <Link href="/register" className="mt-6 inline-flex rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700">Create an account to start your free trial</Link>}
        </section>

        {notice && <p role="status" className="mx-auto mb-6 max-w-3xl rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mx-auto mb-6 max-w-3xl rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}

        {user && !statusLoading && billing && (
          <section className="mx-auto mb-8 flex max-w-5xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <div>
              <p className="font-semibold text-slate-900">
                {billing.hasPaidSubscription
                  ? `Current plan: ${billing.plan || "Subscription"}`
                  : billing.isTrialing
                    ? "Your 3-day free trial is active"
                    : "Your free trial has ended"}
              </p>
              {billing.pendingPlan ? (
                <p className="mt-1 text-sm text-slate-500">
                  {`Next plan: ${plans.find((plan) => plan.key === billing.pendingPlan)?.name || billing.pendingPlan}`}
                  {pendingPlanStartsAt ? ` starts ${pendingPlanStartsAt}` : ""}
                </p>
              ) : accessEndsAt && (
                <p className="mt-1 text-sm text-slate-500">{billing.cancelAtPeriodEnd ? "Access remains active until" : billing.isTrialing ? "Trial ends" : `Current plan renews as ${billing.plan || "your current plan"} on`} {accessEndsAt}</p>
              )}
            </div>
            {billing.canManageBilling && <Button type="button" variant="secondary" loading={portalLoading} onClick={openBillingPortal}><CreditCard className="h-4 w-4" />Manage billing</Button>}
          </section>
        )}

        <section aria-label="Subscription plans" className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2 lg:grid-cols-4">
          <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">Free trial</p>
            <p className="mt-4 text-4xl font-bold">$0</p>
            <p className="mt-1 text-sm text-slate-500">for 3 days</p>
            <p className="mt-4 text-sm leading-6 text-slate-600">Explore profile-matched and worldwide job listings. No payment method needed.</p>
            <ul className="mt-5 space-y-2 text-sm text-slate-600">
              <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />Full job discovery access</li>
              <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />No automatic charge</li>
            </ul>
            {!user && <Link href="/register" className="mt-6 inline-flex justify-center rounded-xl border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">Start free trial</Link>}
            {user && <p className="mt-6 rounded-xl bg-slate-50 px-4 py-2.5 text-center text-sm font-semibold text-slate-600">{statusLoading ? "Checking trial…" : billing?.hasPaidSubscription ? "Paid plan active · free trial ended" : billing?.isTrialing ? "Free trial active" : "Free trial ended"}</p>}
          </article>

          {plans.map((plan) => {
            const isCurrentPlan = billing?.plan === plan.key;
            const currentPlanIsAlreadyActive = billing?.hasPaidSubscription
              && isCurrentPlan
              && !billing.cancelAtPeriodEnd
              && !billing.pendingPlan;
            return (
            <article key={plan.key} className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${plan.featured ? "border-indigo-500 ring-2 ring-indigo-100" : "border-slate-200"}`}>
              {plan.featured && <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Most popular</p>}
              <p className={`text-sm font-semibold ${plan.featured ? "mt-2 text-indigo-700" : "text-slate-500"}`}>{plan.name}</p>
              <p className="mt-4 text-4xl font-bold">{plan.price}</p>
              <p className="mt-1 text-sm text-slate-500">{plan.term} · auto-renews</p>
              <p className="mt-4 min-h-12 text-sm leading-6 text-slate-600">{plan.description}</p>
              <ul className="mt-5 space-y-2 text-sm text-slate-600">
                <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />Profile-matched listings</li>
                <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />Worldwide job search</li>
                <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />Cancel any time</li>
              </ul>
              {user ? (
                <Button
                  type="button"
                  variant={plan.featured ? "primary" : "secondary"}
                  className="mt-6 w-full"
                  loading={busyPlan === plan.key}
                  disabled={Boolean(busyPlan) || statusLoading || currentPlanIsAlreadyActive}
                  onClick={() => canChangePlan ? changePlanImmediately(plan.key) : startCheckout(plan.key)}
                >
                  {currentPlanIsAlreadyActive ? "Current plan" : isCurrentPlan && canChangePlan ? "Resume this plan" : canChangePlan ? "Switch plan now" : "Choose plan"} <ExternalLink className="h-4 w-4" />
                </Button>
              ) : (
                <Link href="/register" className={`mt-6 inline-flex justify-center rounded-xl px-4 py-2.5 text-sm font-semibold ${plan.featured ? "bg-indigo-600 text-white hover:bg-indigo-700" : "border border-slate-200 text-slate-800 hover:bg-slate-50"}`}>
                  Create account to subscribe
                </Link>
              )}
            </article>
            );
          })}
        </section>

        {user && statusLoading && <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading your billing status…</p>}
        <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-5 text-slate-500">
          All prices are in USD. Paid plans are recurring subscriptions managed securely by Stripe. You can cancel through the billing portal; access continues until the current paid period ends.
        </p>
      </div>
      <div className="-mx-5 mt-10 sm:-mx-8">
        <PolicyFooter />
      </div>
    </main>
  );
}
