import Link from "next/link";
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { type Config, whenWords } from "@/lib/automations";
import { dateTime, number } from "@/lib/format";
import { getStages } from "../crm/data";
import { automator } from "./data";
export const metadata = { title: "Marketing Automation" };
export default async function Automations({ params }: { params: Promise<{ slug: string }> }) {
  const w = await automator((await params).slug); const slug = w.tenant.slug, base = `/app/${slug}/modules/automation`; const q = w.feature("automation_runs");
  const [list, stages, brands] = await Promise.all([w.db.from("automations").select("id, name, brand_id, trigger, config, is_on, brands(name), automation_runs(started_at, status)").eq("tenant_id", w.tenant.id).order("name").order("started_at", { referencedTable: "automation_runs", ascending: false }).limit(1, { referencedTable: "automation_runs" }), getStages(w), w.db.from("brands").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id)]);
  if (list.error) throw new Error(list.error.message); const names = { stage: (id: string) => stages.find((s) => s.id === id)?.name ?? "a removed stage" }; const many = (brands.count ?? 0) > 1;
  return (
    <><PageHeader title="Marketing Automation" description="When something happens, do these steps." action={<div className="flex flex-wrap gap-3">{w.can("leads.export") && <ButtonLink variant="secondary" href={`${base}/systems`}>Other systems</ButtonLink>}<ButtonLink href={`${base}/new`}>New automation</ButtonLink></div>} />
      <div className="grid gap-5">
        {!w.feature("module.crm")?.has_access && <Notice>Your plan doesn’t include leads, so only timed automations can run.</Notice>}
        {q && !q.is_unlimited && (q.remaining ?? 0) <= 0 && <Notice tone="warn" title="You’ve used this month’s runs">New runs won’t start until your allowance renews. Leads still arrive as usual.</Notice>}
        {list.data!.length === 0 ? <Empty title="No automations yet">Start with a ready-made one, such as sharing out new leads.</Empty>
          : <Panel><Table head={["Automation", ...(many ? ["Brand"] : []), "Last run", ""]}>{list.data!.map((a) => { const last = a.automation_runs[0]; return (
            <tr key={a.id}><td className="min-w-56"><Link href={`${base}/${a.id}`} className="font-medium hover:text-link">{a.name}</Link><span className="block text-muted">{whenWords(a.trigger, a.config as Config, names)}</span></td>{many && <td>{a.brands?.name ?? "Every brand"}</td>}<td className="whitespace-nowrap">{last ? <>{dateTime(last.started_at)}{last.status === "failed" && <span className="block text-danger">Didn’t finish</span>}</> : <span className="text-muted">Never</span>}</td><td className="text-right"><Badge tone={a.is_on ? "good" : "neutral"}>{a.is_on ? "On" : "Off"}</Badge></td></tr>); })}</Table></Panel>}
        {q && <p className="text-sm text-muted">{q.is_unlimited ? `${number(q.consumed)} runs this month.` : `${number(q.consumed)} of ${number(q.limit_value ?? 0)} runs used this month.`} One run covers all the steps for one lead.</p>}
      </div></>
  );
}
