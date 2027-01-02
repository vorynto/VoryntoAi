import { ActionForm, Submit } from "@/components/form";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { dateTime, number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { setAgent } from "../actions";
export const metadata = { title: "AI Agents" };
type Agent = { key: string; name: string; description: string; without_it: string; is_enabled: boolean; jobs: number; jobs_failed: number; calls: number; problems: number; cost_micros: number; last_used_at: string | null };
export default async function Agents() {
  const { db } = await requireStaff("ai.manage"); const [a, p] = await Promise.all([db.rpc("admin_agents"), db.rpc("admin_ai_overview")]); if (a.error ?? p.error) throw new Error((a.error ?? p.error)!.message);
  const agents = a.data as unknown as Agent[], on = (p.data as unknown as { providers: { is_enabled: boolean; connected: boolean }[] }).providers.some((x) => x.is_enabled && x.connected);
  return (<><PageHeader title="AI Agents" description="Each agent does one kind of work and can only suggest. Switching one off stops it for every company." />
    <div className="grid gap-[18px]">{!on && <Notice tone="warn" title="No AI model is connected">Every agent is working without AI for now, as described on its card. Connect a model under AI Models & Providers.</Notice>}
      <ul className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">{agents.map((g) => <li key={g.key} className="card flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3"><h2 className="text-lg">{g.name}</h2><Badge tone={g.is_enabled ? "good" : "warn"}>{g.is_enabled ? "On" : "Off"}</Badge></div><p className="text-muted">{g.description}</p>
        <dl className="grid grid-cols-3 gap-3 text-sm">{([["Jobs", number(g.jobs)], ["AI calls", number(g.calls)], ["AI cost", `$${(g.cost_micros / 1e6).toFixed(2)}`]] as const).map(([l, v]) => <div key={l}><dt className="text-muted">{l}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>
        <p className="text-sm text-muted">{g.jobs_failed + g.problems ? `${number(g.jobs_failed)} jobs failed and ${number(g.problems)} AI calls were rejected. ` : ""}{g.last_used_at ? `Last asked ${dateTime(g.last_used_at)}.` : "Not used in the last 30 days."}</p>
        <p className="text-sm"><span className="font-semibold">Without AI:</span> <span className="text-muted">{g.without_it}</span></p>
        <ActionForm action={setAgent} className="mt-auto" confirm={g.is_enabled ? `Switch off ${g.name} for every company?` : undefined}><input type="hidden" name="key" value={g.key} /><input type="hidden" name="on" value={g.is_enabled ? "0" : "1"} /><Submit size="sm" variant="secondary" aria-label={`Switch ${g.is_enabled ? "off" : "on"} ${g.name}`}>Switch {g.is_enabled ? "off" : "on"}</Submit></ActionForm></li>)}</ul>
      <p className="text-sm text-muted">Figures cover the last 30 days.</p></div></>);
}
