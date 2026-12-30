import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { agents } from "@/lib/content/site";
export const metadata = { title: "AI agents", description: "Fifteen specialised marketing agents, coordinated by one orchestrator that checks permissions, quotas and approvals.", alternates: { canonical: "/agents" } };
export default async function Agents() {
  const command = (await getCatalog()).features.find((f) => f.key === "module.command_center")?.release_status;
  return (
    <>
      <PageIntro title="One orchestrator, fifteen specialists"><p>You talk to one place. It breaks the goal into tasks, picks the right specialists, checks your plan and permissions, and comes back when something needs a decision.</p></PageIntro>
      <Section className="pt-8!">
        {command && command !== "in_development" ? <Notice title="Released step by step">The AI Command Center {command === "beta" ? "is in beta" : "is available"}. It can plan posters, social posts, tasks, calendar entries and website checks, and it waits for your approval. The other agents are released together with the module they belong to. The rest of this page describes the design we are building.</Notice>
          : <Notice title="In development">Agents are released together with the module they belong to. This page describes the design we are building.</Notice>}
        <ul className="mt-8 grid gap-px overflow-hidden rounded-xl border bg-line sm:grid-cols-2 lg:grid-cols-3">{agents.map(([n, d]) => <li key={n} className="bg-surface p-5"><h2 className="text-base">{n}</h2><p className="mt-1 text-sm text-muted">{d}</p></li>)}</ul>
        <div className="mt-14 grid gap-8 md:grid-cols-3">{[["Limits are code, not instructions","Budgets, quotas and permissions are checked by the platform before any action. An agent cannot talk its way past them."],["Your documents are the source","Answers come from your approved material, with the source shown."],["Everything is recorded","Which agent did what, who approved it, and what happened next."]].map(([t, d]) => <div key={t}><h3 className="text-lg">{t}</h3><p className="mt-2 text-muted">{d}</p></div>)}</div>
      </Section>
      <CallToAction />
    </>
  );
}
