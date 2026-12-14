import { ArrowUpRight, BookmarkCheck, BrainCircuit, ChartNoAxesCombined, SearchCheck, UserRoundCheck } from "lucide-react";

const steps = [
  { number: "01", title: "Tell us what you’re looking for", description: "Build a profile around your skills, experience, and the kind of work you want next.", icon: UserRoundCheck },
  { number: "02", title: "Explore roles with context", description: "Compare opportunities against your profile and see which skills line up or may need a closer look.", icon: SearchCheck },
  { number: "03", title: "Make your next move", description: "Save roles, keep track of your applications, and apply through each listing’s original source.", icon: BookmarkCheck },
];

const features = [
  { title: "Recommendations with reasons", description: "See the skills and preferences behind a match, so you can decide whether a role feels right.", icon: BrainCircuit },
  { title: "Your search, in one place", description: "Discover listings from job sources and follow the original link when you’re ready to apply.", icon: SearchCheck },
  { title: "A calmer way to keep track", description: "Save roles that interest you and keep your application progress organized as you go.", icon: ChartNoAxesCombined },
];

export function Features() {
  return (
    <>
      <section id="how-it-works" className="scroll-mt-12 px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">A little more direction</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-5xl">From your profile to a better shortlist.</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">Job searching can feel scattered. Hirelo gives your experience and preferences a clearer place in the process.</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map(({ number, title, description, icon: Icon }) => (
              <article key={number} className="group rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_35px_-28px_rgba(15,23,42,0.3)] transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-950/[0.05] sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="text-sm font-semibold tabular-nums text-slate-300">{number}</span>
                </div>
                <h3 className="mt-8 text-xl font-semibold tracking-tight text-slate-950">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-12 border-y border-slate-200/70 bg-white/65 px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.78fr_1.22fr] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Made for your next step</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-4xl">Less noise. More useful signals.</h2>
            <p className="mt-5 max-w-lg leading-7 text-slate-600">Hirelo helps you organize the search and understand how a role connects to your experience. You stay in control of every decision.</p>
            <a href="#top" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 transition hover:text-indigo-900">Back to the top <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {features.map(({ title, description, icon: Icon }) => (
              <article key={title} className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <h3 className="mt-5 text-base font-semibold text-slate-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
