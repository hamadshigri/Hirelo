import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Hero } from "@/components/ui/Hero";
import { Features } from "@/components/ui/Features";

export default function Home() {
  return (
    <main id="top" className="min-h-screen overflow-hidden bg-[#f7f8fc] text-slate-950">
      <Hero />
      <Features />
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
      <footer className="border-t border-slate-200/80 px-5 py-7 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Link href="/" aria-label="Hirelo home" className="inline-flex items-center">
            <Image src="/hirelo-logo.png" alt="Hirelo — Find, Apply, Get Hired" width={2048} height={704} className="h-10 w-[132px] object-contain object-left" />
          </Link>
          <p className="text-center text-xs text-slate-500">Discover roles from external sources. Applications happen on the original job site.</p>
          <div className="flex items-center gap-4">
            <Link href="/pricing" className="text-sm font-medium text-slate-600 transition hover:text-indigo-700">Pricing</Link>
            <Link href="/login" className="text-sm font-medium text-slate-600 transition hover:text-indigo-700">Sign in</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
