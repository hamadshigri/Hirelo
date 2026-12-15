"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

function subscribeToHash(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getActionToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token");
}

function AccountActionCard({ title, description, children }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-5 py-10 sm:px-8">
      <section className="w-full max-w-[28rem] rounded-[2rem] border border-slate-200/80 bg-white p-6 shadow-[0_30px_90px_-45px_rgba(15,23,42,0.32)] sm:p-9">
        <Link href="/login" className="text-sm font-medium text-indigo-700 transition hover:text-indigo-900">Back to sign in</Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        {children}
      </section>
    </main>
  );
}

export function ForgotPasswordPanel() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      await api.post("/api/auth/forgot-password", { email });
      setSent(true);
    } catch (requestError) {
      setError(requestError.message || "We couldn't send the reset link. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AccountActionCard
      title="Reset your password"
      description="Enter your account email. If it matches an account, we’ll send a password reset link."
    >
      {sent ? (
        <p role="status" className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
          If an account exists for that email, a reset link will be sent. Check your inbox and spam folder.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div>
            <label htmlFor="reset-email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label>
            <Input id="reset-email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <Button type="submit" className="min-h-12 w-full rounded-xl" loading={sending}>Send reset link</Button>
        </form>
      )}
    </AccountActionCard>
  );
}

export function VerifyEmailPanel() {
  const handledToken = useRef(false);
  const token = useSyncExternalStore(subscribeToHash, getActionToken, () => null);
  const [status, setStatus] = useState("ready");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token || handledToken.current) return;
    handledToken.current = true;
    api.post("/api/auth/verify-email", { token })
      .then(() => {
        window.history.replaceState(null, "", window.location.pathname);
        setStatus("verified");
      })
      .catch(() => {
        window.history.replaceState(null, "", window.location.pathname);
        setStatus("invalid");
      });
  }, [token]);

  const resend = async (event) => {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      await api.post("/api/auth/resend-verification", { email });
      setSent(true);
    } catch (requestError) {
      setError(requestError.message || "We couldn't send a verification link. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AccountActionCard
      title={status === "verified" ? "Email verified" : "Verify your email"}
      description={status === "verified"
        ? "Your account is ready. Sign in to continue."
        : "Check your inbox for the verification link. You can request another link below."}
    >
      {token && status === "ready" ? (
        <p role="status" className="mt-6 text-sm text-slate-600">Checking your verification link…</p>
      ) : status === "verified" ? (
        <Link href="/login" className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 font-semibold text-white transition hover:bg-indigo-700">Continue to sign in</Link>
      ) : (
        <>
          {status === "invalid" && <p role="alert" className="mt-5 text-sm text-rose-600">This verification link is invalid or expired.</p>}
          {sent ? (
            <p role="status" className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
              If the account needs verification, a link will be sent to that email. Check your inbox and spam folder.
            </p>
          ) : (
            <form onSubmit={resend} className="mt-6 space-y-5">
              <div>
                <label htmlFor="verify-email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label>
                <Input id="verify-email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
              <Button type="submit" className="min-h-12 w-full rounded-xl" loading={sending}>Resend verification link</Button>
            </form>
          )}
        </>
      )}
    </AccountActionCard>
  );
}

export function ResetPasswordPanel() {
  const token = useSyncExternalStore(subscribeToHash, getActionToken, () => null);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const actionToken = token;
    try {
      await api.post("/api/auth/reset-password", { token: actionToken, password });
      window.history.replaceState(null, "", window.location.pathname);
      setReset(true);
    } catch (requestError) {
      setError(requestError.message || "We couldn't reset your password. Request a new link.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccountActionCard
      title="Choose a new password"
      description="Your password must be at least 8 characters."
    >
      {reset ? (
        <div className="mt-6">
          <p role="status" className="text-sm leading-6 text-emerald-800">Password updated. You can now sign in with your new password.</p>
          <Link href="/login" className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 font-semibold text-white transition hover:bg-indigo-700">Continue to sign in</Link>
        </div>
      ) : !token ? (
        <div className="mt-6">
          <p role="alert" className="text-sm leading-6 text-rose-600">This reset link is missing or expired. Request a new one to continue.</p>
          <Link href="/forgot-password" className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 font-semibold text-white transition hover:bg-indigo-700">Request a new link</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div>
            <label htmlFor="new-password" className="mb-2 block text-sm font-semibold text-slate-700">New password</label>
            <Input id="new-password" name="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <Button type="submit" className="min-h-12 w-full rounded-xl" loading={submitting}>Update password</Button>
        </form>
      )}
    </AccountActionCard>
  );
}
