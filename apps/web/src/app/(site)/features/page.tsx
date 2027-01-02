import { CallToAction, PageIntro, Section, ServiceTiles } from "@/components/site/bits";
import { ReleaseBadge } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
export const metadata = { title: "Features", description: "Every module in the platform, with its current release status.", alternates: { canonical: "/features" } };
export default async function Features() {
  const { features } = await getCatalog();
  return (<><PageIntro title="Features" eyebrow="Platform"><p>Every module, and where it stands today. Each one works with the same brand, team and approvals.</p></PageIntro>
    <div className="wrap"><ServiceTiles features={features} /></div>
    <Section eyebrow="In every plan" title="The workspace around them."><ul className="grid gap-4 md:grid-cols-3">{features.filter((f) => f.category === "workspace").map((f) => <li key={f.key} className="card"><div className="flex items-start justify-between gap-2"><h3 className="text-[19px]">{f.name}</h3><ReleaseBadge status={f.release_status} /></div><p className="mt-2 text-sm text-muted">{f.description}</p></li>)}</ul></Section>
    <CallToAction /></>);
}
