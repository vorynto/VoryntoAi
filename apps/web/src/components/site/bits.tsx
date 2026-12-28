import type { ReactNode } from "react";
import { ButtonLink } from "../ui";

export const Section = ({ title, intro, children, className = "" }: { title?: string; intro?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`py-16 sm:py-20 ${className}`}><div className="wrap">
    {title && <h2 className="max-w-2xl text-3xl sm:text-4xl">{title}</h2>}
    {intro && <p className="mt-4 max-w-2xl text-lg text-muted">{intro}</p>}
    <div className={title ? "mt-10" : ""}>{children}</div>
  </div></section>
);
export const PageIntro = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="wrap pt-14 pb-4 sm:pt-20"><h1 className="max-w-3xl text-4xl sm:text-5xl">{title}</h1>{children && <div className="mt-5 max-w-2xl text-lg text-muted">{children}</div>}</div>
);
export const Faqs = ({ items }: { items: [string, string][] }) => (
  <div className="divide-y border-y">
    {items.map(([q, a]) => (
      <details key={q} className="group py-4"><summary className="flex list-none items-center justify-between gap-4 font-semibold">{q}<span aria-hidden="true" className="text-xl text-muted transition group-open:rotate-45">+</span></summary><p className="mt-3 max-w-prose text-muted">{a}</p></details>
    ))}
  </div>
);
export const CallToAction = ({ title = "Set up your workspace in a few minutes" }: { title?: string }) => (
  <section className="wrap pb-20"><div className="rounded-2xl bg-deep px-6 py-12 text-white sm:px-12">
    <h2 className="max-w-xl text-3xl sm:text-4xl">{title}</h2>
    <p className="mt-3 max-w-xl text-white/75">Pick a plan, confirm your email and your workspace is created straight away.</p>
    <div className="mt-7 flex flex-wrap gap-3"><ButtonLink href="/pricing" size="lg" className="bg-white! text-deep!">See plans</ButtonLink><ButtonLink href="/demo" size="lg" variant="ghost" className="border border-white/40 text-white! hover:bg-white/10!">Book a demo</ButtonLink></div>
  </div></section>
);
export const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
export const faqSchema = (items: [string, string][]) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
