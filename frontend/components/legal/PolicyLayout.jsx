import Image from "next/image";
import Link from "next/link";

const policyLinks = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refund-policy", label: "Refund policy" },
];

export function PolicyFooter() {
  return (
    <footer className="border-t border-slate-200/80 px-5 py-7 sm:px-8 lg:px-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 sm:flex-row">
        <Link href="/" aria-label="Hirelo home" className="inline-flex items-center">
          <Image
            src="/hirelo-logo.png"
            alt="Hirelo — Find, Apply, Get Hired"
            width={2048}
            height={704}
            className="h-10 w-[132px] object-contain object-left"
          />
        </Link>
        <nav aria-label="Legal and support links" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <Link href="/pricing" className="text-sm font-medium text-slate-600 transition hover:text-indigo-700">Pricing</Link>
          {policyLinks.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm font-medium text-slate-600 transition hover:text-indigo-700">
              {link.label}
            </Link>
          ))}
          <a href="mailto:info@hirelo.com" className="text-sm font-medium text-slate-600 transition hover:text-indigo-700">
            Contact
          </a>
        </nav>
      </div>
    </footer>
  );
}

export function PolicyLayout({ title, description, children }) {
  return (
    <main className="min-h-screen bg-[#f7f8fc] px-5 py-8 text-slate-950 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Hirelo home">
            <Image
              src="/hirelo-logo.png"
              alt="Hirelo — Find, Apply, Get Hired"
              width={2048}
              height={704}
              className="h-11 w-[138px] object-contain object-left"
              priority
            />
          </Link>
          <Link href="/pricing" className="text-sm font-semibold text-indigo-700 hover:text-indigo-900">
            View pricing
          </Link>
        </header>

        <article className="mx-auto my-10 max-w-3xl rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:my-14 sm:px-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Hirelo policies · Last updated December 15, 2026</p>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-4 leading-7 text-slate-600">{description}</p>
          <div className="mt-9 space-y-8 text-sm leading-7 text-slate-700 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-950 [&_li]:ml-5 [&_li]:list-disc [&_ul]:mt-3 [&_ul]:space-y-2 [&_a]:font-medium [&_a]:text-indigo-700 [&_a]:underline [&_a]:underline-offset-2">
            {children}
          </div>
          <p className="mt-10 border-t border-slate-100 pt-6 text-sm text-slate-600">
            Questions or requests? Email <a className="font-semibold text-indigo-700 underline underline-offset-2" href="mailto:info@hirelo.com">info@hirelo.com</a>.
          </p>
        </article>
      </div>
      <PolicyFooter />
    </main>
  );
}
