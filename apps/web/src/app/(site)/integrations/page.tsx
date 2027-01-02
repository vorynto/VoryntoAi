import { TileIcon } from "@/components/icon";
import { CallToAction, PageIntro } from "@/components/site/bits";
import { Badge } from "@/components/ui";
import { integrations, STATES } from "@/lib/content/integrations";
export const metadata = { title: "Integrations", description: "What the platform connects to today, and what comes next.", alternates: { canonical: "/integrations" } };
export default function Integrations() {
  return (<><PageIntro title="Integrations" eyebrow="Connections"><p>What works today, and what comes next. We use each company’s official connection and never ask for your passwords.</p></PageIntro>
    <div className="wrap"><ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{integrations.map((x) => <li key={x.name} className="card"><TileIcon name={x.icon} /><h2 className="mt-3 mb-2 text-[19px]">{x.name}</h2><Badge tone={STATES[x.state].tone}>{STATES[x.state].label}</Badge><p className="mt-3 text-sm text-muted">{x.text}</p></li>)}</ul></div><CallToAction /></>);
}
