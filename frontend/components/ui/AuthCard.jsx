"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

export function AuthCard({ mode = "login" }) {
  const router = useRouter();
  const { login, register, loading: sessionLoading } = useAuth();
  const { addToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const isRegister = mode === "register";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      if (isRegister) {
        await register(email, password);
        addToast("success", "Check your inbox for a verification link.");
        router.push("/verify-email");
      } else {
        const user = await login(email, password);
        addToast("success", "Welcome back!");
        router.push(user.profile?.skills?.length ? "/dashboard" : "/onboarding");
      }
    } catch (error) {
      addToast("error", error.message || "We couldn’t complete that request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sessionLoading) {
    return <div className="h-80 animate-pulse rounded-[2rem] bg-white/70" aria-label="Loading account" />;
  }

  return (
    <section className="relative mx-auto w-full max-w-[28rem] overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white p-6 shadow-[0_30px_90px_-45px_rgba(15,23,42,0.32)] sm:p-9">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Hirelo
      </Link>

      <div className="mt-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><Sparkles className="h-5 w-5" aria-hidden="true" /></span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{isRegister ? "Make your next move." : "Welcome back."}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{isRegister ? "Create your account and start shaping a search around you." : "Sign in to pick up where your job search left off."}</p>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-12 rounded-xl pl-10" required />
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label htmlFor="password" className="text-sm font-semibold text-slate-700">Password</label>
            {isRegister
              ? <span className="text-xs text-slate-400">At least 8 characters</span>
              : <Link href="/forgot-password" className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">Forgot password?</Link>}
          </div>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} placeholder={isRegister ? "Create a password" : "Enter your password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} className="min-h-12 rounded-xl pl-10 pr-11" required />
            <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" className="min-h-12 w-full rounded-xl bg-indigo-600 font-semibold shadow-lg shadow-indigo-600/15 hover:bg-indigo-700" loading={isSubmitting}>
          {isRegister ? "Create my account" : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        {isRegister ? "Already have an account? " : "New to Hirelo? "}
        <Link href={isRegister ? "/login" : "/register"} className="font-semibold text-indigo-700 transition hover:text-indigo-900">
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
      {!isRegister && (
        <p className="mt-3 text-center text-sm text-slate-500">
          Need a verification link?{" "}
          <Link href="/verify-email" className="font-semibold text-indigo-700 transition hover:text-indigo-900">Resend it</Link>
        </p>
      )}
      <p className="mt-5 border-t border-slate-100 pt-5 text-center text-xs leading-5 text-slate-400">By continuing, you agree to use Hirelo to discover roles and apply through their original source.</p>
    </section>
  );
}
