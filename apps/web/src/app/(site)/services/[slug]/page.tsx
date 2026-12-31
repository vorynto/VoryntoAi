import type { Metadata } from "next";
import Link from "next/link";
import { CallToAction, Faqs, JsonLd, Section, faqSchema } from "@/components/site/bits";
import { ButtonLink, Notice, ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { serviceWords } from "@/lib/content/words";
import { getWords, moved } from "@/lib/site";
import { serviceBySlug, services } from "@/lib/content/services";

type P = { params: Promise<{ slug: string }> };
const find = async (slug: string) => { const s = serviceBySlug(slug); return s ? serviceWords(s, await getWords(`service-${slug}`)) : undefined; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params, s = await find(slug);
  return s ? { title: s.title, description: `${s.headline}. ${s.problem}`.slice(0, 155), alternates: { canonical: `/services/${s.slug}` } } : {};
}
export default async function ServicePage({ params }: P) {
  const { slug } = await params, s = await find(slug);
  if (!s) return moved(`/services/${slug}`);
  const { features, plans } = await getCatalog();
  const f = features.find((x) => x.key === s.feature);
  const inPlans = plans.filter((p) => p.entitlements[s.feature]);
  const i = services.findIndex((x) => x.slug === s.slug);
  return (
    <>
      <div className="wrap grid gap-10 pt-14 pb-6 sm:pt-20 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <p className="flex items-center gap-3 font-semibold text-link">{s.title}{f && <ReleaseBadge status={f.release_status} />}</p>
          <h1 className="mt-4 text-4xl sm:text-5xl">{s.headline}</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted">{s.problem}</p>
          <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href="/pricing" size="lg">See plans</ButtonLink><ButtonLink href={`/demo?interest=${s.slug}`} size="lg" variant="secondary">Book a demo</ButtonLink></div>
        </div>
        <ol className="self-end rounded-xl border bg-surface p-6">{s.steps.map((t, n) => <li key={t} className="flex gap-4 border-b py-3.5 first:pt-0 last:border-0 last:pb-0"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-tint text-sm font-bold text-link tabular-nums">{n + 1}</span><span className="font-medium">{t}</span></li>)}</ol>
      </div>
      {f?.release_status === "in_development" && <div className="wrap"><Notice title="This module is still being built">You can’t use it yet, even on a plan that includes it. <Link className="font-semibold underline" href="/contact">Ask us about timing</Link> before you buy if you need it now.</Notice></div>}
      <Section title="What it does"><dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">{s.capabilities.map(([t, d]) => <div key={t} className="border-t pt-4"><dt className="text-lg font-semibold">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div>)}</dl></Section>
      <Section className="bg-surface"><div className="grid gap-10 md:grid-cols-3">
        <div><h2 className="text-xl">Good for</h2><ul className="mt-3 space-y-1.5 text-muted">{s.uses.map((u) => <li key={u}>{u}</li>)}</ul></div>
        <div><h2 className="text-xl">Works with</h2><ul className="mt-3 space-y-1.5 text-muted">{s.integrations.map((u) => <li key={u}>{u}</li>)}</ul></div>
        <div><h2 className="text-xl">Included in</h2>{inPlans.length ? <ul className="mt-3 space-y-1.5 text-muted">{inPlans.map((p) => <li key={p.code}>{p.name}</li>)}</ul> : <p className="mt-3 text-muted">Sold as an add-on or through Enterprise.</p>}<Link href="/pricing" className="mt-3 inline-block font-semibold text-link">Compare plans</Link></div>
      </div></Section>
      <Section title="Questions"><Faqs items={s.faqs} /></Section>
      <nav aria-label="More services" className="wrap flex flex-wrap justify-between gap-4 pb-16">{[services[(i + services.length - 1) % services.length]!, services[(i + 1) % services.length]!].map((o) => <Link key={o.slug} href={`/services/${o.slug}`} className="font-semibold text-link hover:underline">{o.title}</Link>)}</nav>
      <CallToAction />
      <JsonLd data={faqSchema(s.faqs)} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Features", "/features"], [s.title, `/services/${s.slug}`]].map(([name, p], n) => ({ "@type": "ListItem", position: n + 1, name, item: `${process.env.NEXT_PUBLIC_SITE_URL}${p}` })) }} />
    </>
  );
}
