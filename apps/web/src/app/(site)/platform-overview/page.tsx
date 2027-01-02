import Link from "next/link";
import { TileIcon, type IconName } from "@/components/icon";
import { CallToAction, PageIntro, Section, ServiceTiles } from "@/components/site/bits";
import { ButtonLink } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { toPairs } from "@/lib/content/words";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("platform-overview", "/platform-overview");
const icons: IconName[] = ["google", "check", "analytics", "lock", "crm", "billing"];
export default async function Overview() {
  const { features } = await getCatalog(), t = await getWords("platform-overview");
  return (<><PageIntro title={t.title!} eyebrow="Platform"><p>{t.intro}</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{toPairs(t.points!).map(([h, d], i) => <li key={h} className="card"><TileIcon name={icons[i % icons.length]!} /><h2 className="mt-3.5 text-[19px]">{h}</h2><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul></div>
    <Section eyebrow="The connected toolkit" title={t.services_title} intro={<>Agents work across them. <Link href="/ai-agents" className="text-link">Meet the agents</Link>.</>} action={<ButtonLink href="/features" size="sm" variant="secondary">All features</ButtonLink>}><ServiceTiles features={features} /></Section><CallToAction /></>);
}
