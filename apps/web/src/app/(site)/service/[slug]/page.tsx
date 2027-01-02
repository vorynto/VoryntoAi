import type { Metadata } from "next";
import Link from "next/link";
import { Icon, TileIcon, type IconName } from "@/components/icon";
import { CallToAction, Faqs, JsonLd, Section, faqSchema } from "@/components/site/bits";
import { Badge, ButtonLink, Notice, ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { services } from "@/lib/content/services";
import { serviceWords } from "@/lib/content/words";
import { moduleOf, servicePath } from "@/lib/nav";
import { getWords, moved } from "@/lib/site";

type P = { params: Promise<{ slug: string }> };
const find = async (id: string) => { const s = services.find((x) => moduleOf(x.feature).id === id); return s ? serviceWords(s, await getWords(`service-${s.slug}`)) : undefined; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = await find((await params).slug);
  return s ? { title: s.title, description: `${s.headline}. ${s.problem}`.slice(0, 155), alternates: { canonical: servicePath(s) } } : {};
}
const icons: IconName[] = ["creative", "social", "check", "google"];
export default async function ServicePage({ params }: P) {
  const { slug } = await params, s = await find(slug); if (!s) return moved(`/service/${slug}`);
  const { features, plans } = await getCatalog(), f = features.find((x) => x.key === s.feature), m = moduleOf(s.feature), i = services.findIndex((x) => x.slug === s.slug);
  return (
    <>
      <section className="wrap grid items-center gap-8 pt-12 pb-15 md:grid-cols-2 md:pt-[55px] lg:min-h-[560px]">
        <div><p className="eyebrow">AI specialist service</p><h1 className="text-[clamp(40px,5vw,67px)] leading-[1.01]! tracking-[-0.06em]!">{s.title}</h1>
          <p className="mt-6 max-w-[570px] text-[19px] leading-relaxed">{s.headline}.</p><p className="mt-3 max-w-[570px] text-muted">{s.problem}</p>
          <div className="mt-6 flex flex-wrap gap-4"><ButtonLink href="/pricing" size="lg">View plans</ButtonLink><ButtonLink href={`/book-a-demo?interest=${s.slug}`} size="lg" variant="secondary">Book a demo</ButtonLink></div></div>
        <div className="card shadow-[var(--shadow)]!"><div className="flex items-start justify-between gap-3"><TileIcon name={m.icon} />{f && <ReleaseBadge status={f.release_status} />}</div><h2 className="headline mt-[18px] text-[clamp(24px,2.6vw,34px)]!">{m.label}</h2>
          <ol className="mt-5 grid gap-2.5">{s.steps.map((t, n) => <li key={t} className="item"><span className="avatar tabular-nums">{n + 1}</span><span className="font-semibold">{t}</span></li>)}</ol></div>
      </section>
      {f?.release_status === "in_development" && <div className="wrap pb-10"><Notice title="This module is still being built">You can’t use it yet, even on a plan that includes it. <Link className="font-semibold underline" href="/contact">Ask us about timing</Link> before you buy if you need it now.</Notice></div>}
      <Section line title="What you can do."><ul className="grid gap-4 md:grid-cols-2">{s.capabilities.map(([t, d], n) => <li key={t} className="card"><TileIcon name={icons[n % 4]!} /><h3 className="mt-3.5 text-[19px]">{t}</h3><p className="mt-2 text-muted">{d}</p></li>)}</ul>
        <div className="mt-4 grid gap-4 md:grid-cols-2">{([["Good for", s.uses], ["Works with", s.integrations]] as const).map(([t, list]) => <div key={t} className="card"><h3 className="text-[19px]">{t}</h3><ul className="mt-3 grid gap-2 text-sm text-muted">{list.map((u) => <li key={u} className="flex gap-2.5"><Icon name="check" className="mt-0.5 size-4! text-link" />{u}</li>)}</ul></div>)}</div></Section>
      {plans.length > 0 && <Section line title="Available plans." action={<ButtonLink href="/plan-comparison" size="sm" variant="secondary">Compare plans</ButtonLink>}><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{plans.map((p) => <li key={p.code} className="card"><h3 className="mb-2.5 text-[19px]">{p.name}</h3>{p.entitlements[s.feature] ? <Badge tone="good">Included</Badge> : <Badge>Upgrade or add-on</Badge>}</li>)}</ul></Section>}
      <Section line title="Questions."><Faqs items={s.faqs} />
        <nav aria-label="More services" className="mt-8 flex flex-wrap justify-between gap-4">{[services[(i + services.length - 1) % services.length]!, services[(i + 1) % services.length]!].map((o) => <Link key={o.slug} href={servicePath(o)} className="font-semibold text-link hover:underline">{o.title}</Link>)}</nav></Section>
      <CallToAction />
      <JsonLd data={faqSchema(s.faqs)} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Features", "/features"], [s.title, servicePath(s)]].map(([name, p], n) => ({ "@type": "ListItem", position: n + 1, name, item: `${process.env.NEXT_PUBLIC_SITE_URL}${p}` })) }} />
    </>
  );
}
