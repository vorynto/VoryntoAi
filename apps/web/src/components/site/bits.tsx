import Link from "next/link";
import type { ReactNode } from "react";
import type { Feature } from "@/lib/catalog";
import { services } from "@/lib/content/services";
import { moduleOf, servicePath } from "@/lib/nav";
import { wordsFor } from "@/lib/content/words";
import { getSite, getWords } from "@/lib/site";
import { TileIcon } from "../icon";
import { ButtonLink, ReleaseBadge } from "../ui";

/** The heading row above a block: a small label, the heading, and a button on the right. */
export const HeadRow = ({ eyebrow, title, intro, action }: { eyebrow?: string; title: string; intro?: ReactNode; action?: ReactNode }) => (
  <div className="mb-6 flex flex-col items-start justify-between gap-5 md:flex-row md:items-end"><div>{eyebrow && <p className="eyebrow mb-1!">{eyebrow}</p>}<h2 className="headline">{title}</h2>{intro && <p className="mt-3 max-w-2xl text-muted">{intro}</p>}</div>{action}</div>
);
export const Section = ({ eyebrow, title, intro, action, children, line, className = "" }: { eyebrow?: string; title?: string; intro?: ReactNode; action?: ReactNode; children: ReactNode; line?: boolean; className?: string }) => (
  <section className={`wrap ${className}`}><div className={`py-11 md:py-20 ${line ? "border-t" : ""}`}>{title && <HeadRow eyebrow={eyebrow} title={title} intro={intro} action={action} />}{children}</div></section>
);
export const PageIntro = ({ title, eyebrow = "Vorynto AI", children }: { title: string; eyebrow?: string; children?: ReactNode }) => (
  <div className="wrap"><div className="max-w-[950px] pt-12 pb-11 md:pt-[85px]"><p className="eyebrow">{eyebrow}</p><h1 className="display break-words">{title}</h1>{children && <div className="mt-6 max-w-[570px] text-[19px] leading-relaxed text-muted">{children}</div>}</div></div>
);
export const Faqs = ({ items }: { items: [string, string][] }) => (
  <div className="card py-1.5!">
    {items.map(([q, a]) => (
      <details key={q} className="group border-b py-[18px] last:border-0"><summary className="flex list-none items-center justify-between gap-4 font-semibold">{q}<span aria-hidden="true" className="text-xl text-link transition group-open:rotate-45">+</span></summary><p className="mt-3 max-w-prose text-muted">{a}</p></details>
    ))}
  </div>
);
export async function ServiceTiles({ features, only }: { features: Feature[]; only?: string[] }) { const { words } = await getSite(); return (
  <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{services.filter((s) => !only || only.includes(s.slug)).map((s) => { const f = features.find((x) => x.key === s.feature); return (
    <li key={s.slug}><Link href={servicePath(s)} className="card flex h-full min-h-[195px] flex-col gap-3"><span className="flex items-start justify-between gap-3"><TileIcon name={moduleOf(s.feature).icon} /><ReleaseBadge status={f?.release_status ?? "in_development"} /></span><span className="text-[19px] font-bold tracking-[-0.025em]">{s.title}</span><span className="flex-1 text-sm text-muted">{wordsFor(`service-${s.slug}`, words[`service-${s.slug}`]?.text).headline}</span><span className="text-sm font-semibold text-link">Explore service</span></Link></li>); })}</ul>
); }
export async function CallToAction({ title }: { title?: string }) { const t = await getWords("call-to-action"); return (
  <section className="wrap py-11 md:py-20"><div className="glow flex flex-col items-start justify-between gap-5 rounded-[20px] border p-7 md:flex-row md:items-center md:p-11"><div><h2 className="headline">{title ?? t.title}</h2><p className="mt-3 text-muted">{t.text}</p></div><ButtonLink href="/pricing" size="lg">Explore plans</ButtonLink></div></section>
); }
export const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
export const faqSchema = (items: [string, string][]) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
