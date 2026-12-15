import Link from "next/link";
import Image from "next/image";
import { ArrowDown, ArrowRight, BriefcaseBusiness, Sparkles } from "lucide-react";

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden px-5 pb-20 pt-6 sm:px-8 lg:px-12 lg:pb-28">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -right-28 -top-32 h-[32rem] w-[32rem] rounded-full bg-indigo-200/40 blur-3xl" />
        <div className="absolute -left-40 top-72 h-80 w-80 rounded-full bg-emerald-100/70 blur-3xl" />
      </div>

      <nav className="mx-auto flex max-w-7xl items-center justify-between" aria-label="Main navigation">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Hirelo home">
          <Image
            src="/hirelo-logo.png"
            alt="Hirelo — Find, Apply, Get Hired"
            width={2048}
            height={704}
            priority
            className="h-12 w-[148px] object-contain object-left sm:w-[170px]"
          />
        </Link>
        <div className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
          <a href="#how-it-works" className="transition hover:text-slate-950">How it works</a>
          <a href="#features" className="transition hover:text-slate-950">Why Hirelo</a>
          <Link href="/pricing" className="transition hover:text-slate-950">Pricing</Link>
          <Link href="/pricing" className="transition hover:text-slate-950">Pricing</Link>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/login" className="rounded-full px-3 py-2 text-sm font-semibold text-slate-700 transition hover:text-slate-950 sm:px-4">
            Log in
          </Link>
          <Link href="/register" className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-700 sm:px-5">
            Get started <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </nav>

      <div className="mx-auto grid max-w-7xl items-center gap-14 pt-16 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:pt-24">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/75 px-3.5 py-2 text-xs font-semibold tracking-wide text-indigo-700 shadow-sm shadow-indigo-950/[0.03] sm:text-sm">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> A more thoughtful way to job hunt
          </div>
          <h1 className="mt-7 text-5xl font-semibold leading-[1.06] tracking-[-0.055em] text-slate-950 sm:text-6xl lg:text-[4.5rem]">
            Your next role should <span className="text-indigo-600">fit you.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600 sm:text-xl">
            Discover opportunities around your skills, experience, and goals. Spend less time searching and more time moving forward.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white shadow-xl shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-700">
              Build your free profile <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white/80 px-6 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-white">
              See how it works <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-500">
            <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Profile-led discovery</span>
            <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Apply at the original source</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[34rem] lg:ml-auto">
          <div className="absolute -inset-5 rounded-[2.5rem] bg-gradient-to-br from-indigo-100/80 via-white to-emerald-100/80 blur-xl" />
          <div className="relative overflow-hidden rounded-[2rem] border border-white bg-white/90 p-5 shadow-[0_35px_100px_-45px_rgba(30,41,59,0.35)] sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></span>
                <div><p className="text-sm font-semibold text-slate-900">A clearer search</p><p className="mt-0.5 text-xs text-slate-500">Built around what matters to you</p></div>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Your goals first</span>
            </div>

            <div className="py-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Your career picture</p>
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[{ label: "Skills", value: "What you know", icon: "01" }, { label: "Experience", value: "Where you’ve been", icon: "02" }, { label: "Preferences", value: "Where you want to go", icon: "03" }].map((item) => (
                  <div key={item.label} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 sm:p-4">
                    <span className="text-[11px] font-semibold text-indigo-500">{item.icon}</span>
                    <p className="mt-4 text-xs font-semibold text-slate-900 sm:text-sm">{item.label}</p>
                    <p className="mt-1 text-[10px] leading-4 text-slate-500 sm:text-xs">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950 p-5 text-white sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-indigo-200"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
                <div><p className="text-sm font-semibold">Relevant opportunities</p><p className="mt-0.5 text-xs text-slate-400">A shortlist shaped by your profile</p></div>
              </div>
              <div className="mt-5 flex items-center gap-2" aria-hidden="true">
                <span className="h-1.5 flex-1 rounded-full bg-indigo-400" />
                <span className="h-1.5 flex-1 rounded-full bg-indigo-400/60" />
                <span className="h-1.5 flex-1 rounded-full bg-white/15" />
                <span className="ml-1 text-[10px] font-medium text-slate-400">discover · compare · apply</span>
              </div>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-white bg-white px-4 py-3 shadow-xl sm:block">
            <p className="text-xs font-semibold text-slate-900">Your search, with more direction</p>
            <p className="mt-1 text-[11px] text-slate-500">One profile. More relevant paths.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
