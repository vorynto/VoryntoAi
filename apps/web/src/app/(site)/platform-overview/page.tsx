import Link from "next/link";
import { TileIcon, type IconName } from "@/components/icon";
import { CallToAction, PageIntro, Section, ServiceTiles } from "@/components/site/bits";
import { ButtonLink } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Platform overview", description: "How brands, modules, approvals and results fit together in one marketing workspace.", alternates: { canonical: "/platform-overview" } };
const parts: [IconName, string, string][] = [["google", "Your brand comes first", "Colours, logo, tone and saved facts are kept in one place, and every module uses them."], ["check", "People approve", "Posters, posts, ads and emails wait for someone who is allowed to say yes. An approval covers the exact version they saw."], ["analytics", "Results come back", "Leads, spend and sales are counted by channel and campaign, each marked as measured or typed in."], ["lock", "Companies stay apart", "Every record belongs to one company, and the database itself refuses requests from anyone else."], ["crm", "The right access", "Fifteen ready-made roles, or your own. Each person sees only what their job needs."], ["billing", "Limits you can see", "What the plan includes, what was used and what is left, counted as work is done."]];
export default async function Overview() {
  const { features } = await getCatalog();
  return (<><PageIntro title="Platform overview" eyebrow="Platform"><p>One workspace that connects business goals, brand knowledge and daily marketing work.</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{parts.map(([icon, t, d]) => <li key={t} className="card"><TileIcon name={icon} /><h2 className="mt-3.5 text-[19px]">{t}</h2><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul></div>
    <Section eyebrow="The connected toolkit" title="Thirteen services, one system." intro={<>Agents work across them. <Link href="/ai-agents" className="text-link">Meet the agents</Link>.</>} action={<ButtonLink href="/features" size="sm" variant="secondary">All features</ButtonLink>}><ServiceTiles features={features} /></Section><CallToAction /></>);
}
