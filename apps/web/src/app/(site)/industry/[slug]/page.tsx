import type { Metadata } from "next";
import { TileIcon, type IconName } from "@/components/icon";
import { CallToAction, PageIntro, Section, ServiceTiles } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { industryPath } from "@/lib/content/addresses";
import { industries } from "@/lib/content/industries";
import { industryWords } from "@/lib/content/words";
import { getWords, moved } from "@/lib/site";
type P = { params: Promise<{ slug: string }> };
const find = async (slug: string) => { const i = industries.find((x) => industryPath(x.slug) === `/industry/${slug}`); return i ? industryWords(i, await getWords(`industry-${i.slug}`)) : undefined; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const i = await find((await params).slug);
  return i ? { title: `${i.name} marketing`, description: `${i.headline}. ${i.intro}`.slice(0, 155), alternates: { canonical: industryPath(i.slug) } } : {};
}
const icons: IconName[] = ["creative", "social", "check"];
export default async function IndustryPage({ params }: P) {
  const { slug } = await params, i = await find(slug); if (!i) return moved(`/industry/${slug}`); const { features } = await getCatalog();
  return (
    <>
      <PageIntro eyebrow={i.name} title={i.headline}><p>{i.intro}</p></PageIntro>
      <div className="wrap"><ul className="grid gap-4 md:grid-cols-3">{i.jobs.map(([t, d], n) => <li key={t} className="card"><TileIcon name={icons[n % 3]!} /><h2 className="mt-3.5 text-[19px]">{t}</h2><p className="mt-2 text-muted">{d}</p></li>)}</ul><div className="mt-4"><Notice tone="warn" title={`Worth checking in ${i.name.toLowerCase()}`}>{i.care}</Notice></div></div>
      <Section eyebrow="Where most teams start" title="Services for your first month."><ServiceTiles features={features} only={i.services} /></Section>
      <CallToAction />
    </>
  );
}
