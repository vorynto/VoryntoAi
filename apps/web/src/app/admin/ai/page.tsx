import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Notice, PageHeader, Panel, Table, TextField } from "@/components/ui";
import { number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { saveProvider } from "../actions";
export const metadata = { title: "AI providers" };
type Overview = {
  providers: { key: string; name: string; is_external: boolean; is_enabled: boolean; connected: boolean; model: string; priority: number; input_price_micros: number; output_price_micros: number; daily_budget_micros: number | null }[];
  workers: { name: string; last_seen_at: string }[]; queue: { queued: number; running: number; failed_today: number };
  usage: { provider: string; runs: number; problems: number; input_tokens: number; output_tokens: number; cost_micros: number; avg_latency_ms: number }[];
};
const keys: Record<string, string> = { local: "LOCAL_AI_URL", anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY" };
const usd = (micros: number) => `$${(micros / 1e6).toFixed(micros && micros < 10_000 ? 4 : 2)}`;
export default async function Ai() {
  const s = await requireStaff("ai.manage"); const { data, error } = await s.db.rpc("admin_ai_overview"); if (error) throw new Error(error.message); const o = data as unknown as Overview;
  return (
    <><PageHeader title="AI providers" description="Which models may write poster copy, in what order, and how much they may spend." />
      <div className="grid gap-5">
        {!o.workers.length && <Notice tone="danger" title="No worker is running">Posters are queuing but nothing is making them. Start the worker process, as described in the deployment guide.</Notice>}
        <dl className="grid gap-5 sm:grid-cols-4">{([["Workers", o.workers.length], ["Waiting", o.queue.queued], ["In progress", o.queue.running], ["Failed in 24 hours", o.queue.failed_today]] as const).map(([l, n]) => <div key={l} className="rounded-xl border bg-surface p-5"><dt className="text-sm text-muted">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{number(n)}</dd></div>)}</dl>
        {o.providers.map((p) => (
          <Panel key={p.key} title={p.name} action={<span className="flex gap-2">{p.is_enabled ? <Badge tone="good">On</Badge> : <Badge>Off</Badge>}{p.connected ? <Badge tone="good">Set up on the worker</Badge> : <Badge tone={p.is_enabled ? "warn" : "neutral"}>Not set up</Badge>}</span>}
            description={<>{p.is_external ? "An outside company. Used only for customers who have allowed it in their settings." : "Runs on your own servers."}{!p.connected && <> Set <code>{keys[p.key]}</code> on the worker to connect it.</>}</>}>
            <ActionForm action={saveProvider} className="space-y-4"><input type="hidden" name="key" value={p.key} />
              <div className="grid gap-4 sm:grid-cols-2"><TextField id={`${p.key}-model`} label="Model name" name="model" defaultValue={p.model} maxLength={200} hint="Exactly as the provider writes it." /><TextField id={`${p.key}-priority`} label="Order" name="priority" type="number" min={1} max={999} defaultValue={p.priority} required hint="Lower numbers are tried first." />
                <TextField id={`${p.key}-in`} label="Input price, USD per million tokens" name="input_price" inputMode="decimal" defaultValue={p.input_price_micros / 1e6} required /><TextField id={`${p.key}-out`} label="Output price, USD per million tokens" name="output_price" inputMode="decimal" defaultValue={p.output_price_micros / 1e6} required />
                <TextField id={`${p.key}-budget`} label="Daily budget, USD" name="budget" inputMode="decimal" defaultValue={p.daily_budget_micros ? p.daily_budget_micros / 1e6 : ""} required={p.is_external} hint={p.is_external ? "When it’s spent, the next provider takes over until midnight UTC." : "Leave blank for no limit."} /></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={p.is_enabled} className="size-4" />Use this provider</label><Submit size="sm">Save</Submit></ActionForm>
          </Panel>))}
        <Panel title="Last 30 days" description="Costs are worked out from the prices above. Your provider’s bill is the final word.">{o.usage.length ? <Table head={["Provider", "Calls", "Failed or rejected", "Input tokens", "Output tokens", "Average time", "Cost"]}>{o.usage.map((u) => <tr key={u.provider}><td>{o.providers.find((p) => p.key === u.provider)?.name ?? u.provider}</td><td>{number(u.runs)}</td><td>{number(u.problems)}</td><td>{number(u.input_tokens)}</td><td>{number(u.output_tokens)}</td><td>{(u.avg_latency_ms / 1000).toFixed(1)} s</td><td>{usd(u.cost_micros)}</td></tr>)}</Table> : <Empty title="No model has been used yet">Posters are made from the customer’s own words until a provider is on.</Empty>}</Panel>
      </div></>
  );
}
