import { TileIcon } from "@/components/icon";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { agents, levels } from "@/lib/content/site";
import { moduleOf } from "@/lib/nav";
import { getWords } from "@/lib/site";
export const metadata = { title: "AI agents", description: "Fifteen specialised marketing agents, coordinated by one orchestrator that checks permissions, quotas and approvals.", alternates: { canonical: "/ai-agents" } };
const rules = [["Limits are code, not instructions","Budgets, quotas and permissions are checked by the platform before any action. An agent cannot talk its way past them."],["Your documents are the source","Answers come from your approved material, with the source shown."],["Everything is recorded","Which agent did what, who approved it, and what happened next."]];
export default async function Agents() {
  const command = (await getCatalog()).features.find((f) => f.key === "module.command_center")?.release_status, t = await getWords("home");
  return (
    <>
      <PageIntro title="One orchestrator, fifteen specialists" eyebrow="AI agents"><p>You talk to one place. It breaks the goal into tasks, picks the right specialists, checks your plan and permissions, and comes back when something needs a decision.</p></PageIntro>
      <div className="wrap">
        {command && command !== "in_development" ? <Notice title="Released step by step">The AI Command Center {command === "beta" ? "is in beta" : "is available"}. It can plan posters, social posts, tasks, calendar entries and website checks, and it waits for your approval. The other agents are released together with the module they belong to. The rest of this page describes the design we are building.</Notice>
          : <Notice title="In development">Agents are released together with the module they belong to. This page describes the design we are building.</Notice>}
        <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{agents.map(([n, d, f]) => <li key={n} className="card"><TileIcon name={f ? moduleOf(f).icon : "command"} /><h2 className="mt-3.5 text-[19px]">{n}</h2><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul>
      </div>
      <Section eyebrow="Your rules" title={t.levels_title} intro={t.levels_intro}><ol className="grid gap-4 md:grid-cols-5">{levels.map(([t, d], i) => <li key={t} className="card"><span className="block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-linear-to-r from-[var(--brand-2)] to-brand" style={{ width: `${4 + i * 24}%` }} /></span><h3 className="mt-4 text-[17px]">{t}</h3><p className="mt-1.5 text-sm text-muted">{d}</p></li>)}</ol></Section>
      <Section line title="What keeps them in line."><ul className="grid gap-4 md:grid-cols-3">{rules.map(([t, d]) => <li key={t} className="card"><h3 className="text-[19px]">{t}</h3><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul></Section>
      <CallToAction />
    </>
  );
}
