import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Hero } from "@/components/ui/Hero";
import { Features } from "@/components/ui/Features";
import { PolicyFooter } from "@/components/legal/PolicyLayout";

export default function Home() {
  return (
    <main id="top" className="min-h-screen overflow-hidden bg-[#f7f8fc] text-slate-950">
      <Hero />
      <Features />
      <section id="legal" aria-labelledby="legal-heading" className="px-5 py-12 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Helpful details</p>
            <h2 id="legal-heading" className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Legal information</h2>
            <p className="mt-3 leading-7 text-slate-600">Review how Hirelo works, how we handle your information, and what applies to subscriptions and refunds.</p>
          </div>
          <nav aria-label="Legal policies" className="mt-6 grid gap-3 sm:grid-cols-3">
            <Link href="/terms" className="rounded-2xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/50">
              <span className="font-semibold text-slate-950">Terms of Service</span>
              <span className="mt-1 block text-sm text-slate-600">Using Hirelo and your account</span>
            </Link>
            <Link href="/privacy" className="rounded-2xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/50">
              <span className="font-semibold text-slate-950">Privacy Policy</span>
              <span className="mt-1 block text-sm text-slate-600">How your information is handled</span>
            </Link>
            <Link href="/refund-policy" className="rounded-2xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/50">
              <span className="font-semibold text-slate-950">Cancellation &amp; Refund Policy</span>
              <span className="mt-1 block text-sm text-slate-600">Subscriptions, cancellations, and refunds</span>
            </Link>
          </nav>
        </div>
      </section>
      <section className="px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-12 text-white sm:px-12 sm:py-16 lg:px-16">
          <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full bg-indigo-500/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-44 left-1/3 h-96 w-96 rounded-full bg-emerald-400/15 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Your next chapter</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">Make your next search feel more like yours.</h2>
              <p className="mt-4 max-w-xl leading-7 text-slate-300">Start with the experience you already have. Hirelo can help you bring it into focus.</p>
            </div>
            <Link href="/register" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-slate-950 transition hover:-translate-y-0.5 hover:bg-indigo-50">
              Get started <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
      <PolicyFooter />
    </main>
  );
}
