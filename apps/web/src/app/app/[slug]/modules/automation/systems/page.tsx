import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHeader, Panel, Table, TextField } from "@/components/ui";
import { delivered } from "@/lib/automations";
import { dateTime } from "@/lib/format";
import { deleteSystem, saveSystem, showKey, testSystem } from "../actions";
import { automator } from "../data";
export const metadata = { title: "Other systems" };
export default async function Systems({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await automator(slug); if (!w.can("leads.export")) notFound(); const base = `/app/${slug}/modules/automation`;
  const [hooks, sent] = await Promise.all([w.db.from("webhooks").select("id, name, url").eq("tenant_id", w.tenant.id).order("name"), w.db.from("webhook_deliveries").select("id, status, attempts, code, error, send_after, created_at, webhooks(name), leads(id, name)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(30)]); const error = hooks.error ?? sent.error; if (error) throw new Error(error.message);
  const own = (h?: string) => <><input type="hidden" name="slug" value={slug} />{h && <input type="hidden" name="webhook" value={h} />}</>;
  const fields = (h?: { id: string; name: string; url: string }) => <div className="grid gap-4 sm:grid-cols-[1fr_2fr]"><TextField label="Name" name="name" id={`name-${h?.id ?? "new"}`} maxLength={80} required defaultValue={h?.name} /><TextField label="Webhook address" name="url" id={`url-${h?.id ?? "new"}`} type="url" maxLength={500} required placeholder="https://" defaultValue={h?.url} /></div>;
  return (
    <><Link href={base} className="text-sm font-semibold text-link">Automations</Link><div className="mt-2"><PageHeader title="Other systems" description="Pass leads on to your own software, or to a service such as Zapier or Make." /></div>
      <div className="grid gap-5">
        <Panel title="Connect a system" description="Ask whoever looks after it for its webhook address. Everyone’s details in an automation that uses it are sent there."><ActionForm key={hooks.data!.length} action={saveSystem} className="space-y-4">{own()}{fields()}<Submit>Connect</Submit></ActionForm></Panel>
        {hooks.data!.length === 0 ? <Empty title="Nothing connected yet">After you connect a system, add the step “Send the lead to another system” to an automation.</Empty> : hooks.data!.map((h) => <Panel key={h.id} title={h.name}>
          <ActionForm action={saveSystem} className="space-y-4">{own(h.id)}{fields(h)}<Submit variant="secondary">Save</Submit></ActionForm>
          <div className="mt-5 flex flex-wrap items-start gap-3 border-t pt-5"><ActionForm action={testSystem}>{own(h.id)}<Submit size="sm" variant="secondary" aria-label={`Send a test to ${h.name}`}>Send a test</Submit></ActionForm><ActionForm action={showKey} className="min-w-0 break-all">{own(h.id)}<Submit size="sm" variant="ghost" aria-label={`Show the signing key for ${h.name}`}>Show signing key</Submit></ActionForm><ActionForm action={deleteSystem} confirm={`Remove ${h.name}? Anything still waiting to be sent to it is dropped.`}>{own(h.id)}<Submit size="sm" variant="ghost" aria-label={`Remove ${h.name}`}>Remove</Submit></ActionForm></div></Panel>)}
        {sent.data!.length > 0 && <Panel title="What was sent" description="The last 30. Records are kept for 90 days."><Table head={["When", "System", "Lead", "Result"]}>{sent.data!.map((d) => { const r = delivered(d); return <tr key={d.id}><td className="whitespace-nowrap">{dateTime(d.created_at)}</td><td>{d.webhooks?.name}</td><td>{d.leads ? <Link href={`/app/${slug}/modules/crm/${d.leads.id}`} className="text-link">{d.leads.name}</Link> : "Test"}</td><td><Badge tone={r.tone}>{r.label}</Badge>{r.detail && <span className="mt-1 block text-muted">{r.detail}</span>}{d.status === "queued" && d.attempts > 0 && <span className="block text-muted">Next try {dateTime(d.send_after)}.</span>}</td></tr>; })}</Table></Panel>}
      </div>{sent.data!.some((d) => d.status === "sending" || (d.status === "queued" && !d.attempts)) && <AutoRefresh />}</>
  );
}
