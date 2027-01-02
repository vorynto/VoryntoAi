import { CallToAction, PageIntro, Section, ServiceTiles } from "@/components/site/bits";
import { ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("features", "/features");
export default async function Features() {
  const { features } = await getCatalog(), t = await getWords("features");
  return (<><PageIntro title={t.title!} eyebrow="Platform"><p>{t.intro}</p></PageIntro>
    <div className="wrap"><ServiceTiles features={features} /></div>
    <Section eyebrow="In every plan" title={t.workspace_title}><ul className="grid gap-4 md:grid-cols-3">{features.filter((f) => f.category === "workspace").map((f) => <li key={f.key} className="card"><div className="flex items-start justify-between gap-2"><h3 className="text-[19px]">{f.name}</h3><ReleaseBadge status={f.release_status} /></div><p className="mt-2 text-sm text-muted">{f.description}</p></li>)}</ul></Section>
    <CallToAction /></>);
}
