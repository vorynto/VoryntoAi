import { TileIcon } from "@/components/icon";
import { CallToAction, PageIntro, Section } from "@/components/site/bits";
import { Notice } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { agents, levels } from "@/lib/content/site";
import { moduleOf } from "@/lib/nav";
import { toPairs } from "@/lib/content/words";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("ai-agents", "/ai-agents");
export default async function Agents() {
  const command = (await getCatalog()).features.find((f) => f.key === "module.command_center")?.release_status, t = await getWords("ai-agents");
  return (
    <>
      <PageIntro title={t.title!} eyebrow="AI agents"><p>{t.intro}</p></PageIntro>
      <div className="wrap">
        {command && command !== "in_development" ? <Notice title="Released step by step">The AI Command Center {command === "beta" ? "is in beta" : "is available"}. It can plan posters, social posts, tasks, calendar entries and website checks, and it waits for your approval. The other agents are released together with the module they belong to. The rest of this page describes the design we are building.</Notice>
          : <Notice title="In development">Agents are released together with the module they belong to. This page describes the design we are building.</Notice>}
        <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{agents.map(([n, d, f]) => <li key={n} className="card"><TileIcon name={f ? moduleOf(f).icon : "command"} /><h2 className="mt-3.5 text-[19px]">{n}</h2><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul>
      </div>
      <Section eyebrow="Your rules" title={t.levels_title} intro={t.levels_intro}><ol className="grid gap-4 md:grid-cols-5">{levels.map(([t, d], i) => <li key={t} className="card"><span className="block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-linear-to-r from-[var(--brand-2)] to-brand" style={{ width: `${4 + i * 24}%` }} /></span><h3 className="mt-4 text-[17px]">{t}</h3><p className="mt-1.5 text-sm text-muted">{d}</p></li>)}</ol></Section>
      <Section line title={t.rules_title}><ul className="grid gap-4 md:grid-cols-3">{toPairs(t.rules!).map(([t, d]) => <li key={t} className="card"><h3 className="text-[19px]">{t}</h3><p className="mt-2 text-sm text-muted">{d}</p></li>)}</ul></Section>
      <CallToAction />
    </>
  );
}
