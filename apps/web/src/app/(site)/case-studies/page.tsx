import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { TileIcon, type IconName } from "@/components/icon";
import { ButtonLink } from "@/components/ui";
import { toList, toPairs } from "@/lib/content/words";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("case-studies", "/case-studies");
const icons: IconName[] = ["creative", "crm", "meta"];
export default async function CaseStudies() {
  const t = await getWords("case-studies");
  return (<><PageIntro eyebrow="Case studies" title={t.title!}><p>{t.intro}</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-3">{toPairs(t.examples!).map(([h, steps], i) => <li key={h} className="card"><TileIcon name={icons[i % icons.length]!} /><p className="mt-3.5 mb-2"><span className="pill">Example</span></p><h2 className="text-[21px]">{h}</h2><ol className="mt-4 grid gap-2.5 text-sm">{toList(steps).map((s, n) => <li key={s} className="item"><span className="avatar tabular-nums">{n + 1}</span>{s}</li>)}</ol></li>)}</ul></div>
    <Section><ButtonLink href="/demo">Explore the demo</ButtonLink></Section><CallToAction /></>);
}
