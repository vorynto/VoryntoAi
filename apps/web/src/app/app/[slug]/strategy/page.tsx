import Link from "next/link";
import { TileIcon } from "@/components/icon";
import { Badge, ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { date } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { GOALS, STRATEGY_STATUS } from "@/lib/strategy";
export const metadata = { title: "Marketing Strategy" };
export default async function Strategies({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug), may = w.can("tasks.edit");
  const { data, error } = await w.db.from("strategies").select("id, name, goal, status, from_day, to_day, brands(name)").eq("tenant_id", w.tenant.id).order("from_day", { ascending: false }).limit(200); if (error) throw new Error(error.message);
  const order = { active: 0, draft: 1, finished: 2 } as Record<string, number>, list = [...data].sort((a, b) => order[a.status]! - order[b.status]!);
  return (
    <><PageHeader title="Marketing Strategy" description="What each brand wants from the coming months, who it talks to, and how the budget is shared." action={may && <ButtonLink href={`/app/${slug}/strategy/new`}>New strategy</ButtonLink>} />
      <Panel>{list.length ? <ul className="grid gap-2.5">{list.map((s) => { const [label, tone] = STRATEGY_STATUS[s.status as keyof typeof STRATEGY_STATUS]; return <li key={s.id}><Link href={`/app/${slug}/strategy/${s.id}`} className="item hover:border-brand"><TileIcon name="google" /><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{s.name}</span><span className="block text-sm text-muted">{GOALS[s.goal as keyof typeof GOALS]}, {s.brands?.name}, {date(s.from_day)} to {date(s.to_day)}</span></span><Badge tone={tone}>{label}</Badge></Link></li>; })}</ul>
        : <Empty title="No strategy yet">{may ? "Start with one goal for the next three months." : "Strategies your team writes appear here."}</Empty>}</Panel></>
  );
}
