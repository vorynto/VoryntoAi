import type { Metadata } from "next";
import Link from "next/link";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { Notice, ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { industryWords } from "@/lib/content/words";
import { getWords, moved } from "@/lib/site";
import { industryBySlug } from "@/lib/content/industries";
import { serviceBySlug } from "@/lib/content/services";
type P = { params: Promise<{ slug: string }> };
const find = async (slug: string) => { const i = industryBySlug(slug); return i ? industryWords(i, await getWords(`industry-${slug}`)) : undefined; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params, i = await find(slug);
  return i ? { title: `${i.name} marketing`, description: `${i.headline}. ${i.intro}`.slice(0, 155), alternates: { canonical: `/industries/${i.slug}` } } : {};
}
export default async function IndustryPage({ params }: P) {
  const { slug } = await params, i = await find(slug);
  if (!i) return moved(`/industries/${slug}`);
  const { features } = await getCatalog();
  return (
    <>
      <PageIntro title={i.headline}><p>{i.intro}</p></PageIntro>
      <Section className="pt-8!">
        <dl className="grid gap-8 md:grid-cols-3">{i.jobs.map(([t, d]) => <div key={t} className="border-t-2 border-brand pt-4"><dt className="text-lg font-semibold">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div>)}</dl>
        <div className="mt-12"><Notice tone="warn" title={`Worth checking in ${i.name.toLowerCase()}`}>{i.care}</Notice></div>
        <h2 className="mt-14 text-2xl">Where most teams start</h2>
        <ul className="mt-5 divide-y border-y">{i.services.map((slug) => { const s = serviceBySlug(slug)!; return <li key={slug}><Link href={`/services/${slug}`} className="group flex flex-wrap items-center justify-between gap-3 py-4"><span><span className="font-semibold group-hover:text-link">{s.title}</span><span className="block text-sm text-muted">{s.headline}</span></span><ReleaseBadge status={features.find((f) => f.key === s.feature)?.release_status ?? "in_development"} /></Link></li>; })}</ul>
      </Section>
      <CallToAction />
    </>
  );
}
