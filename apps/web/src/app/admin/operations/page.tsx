import { ActionForm, Submit } from "@/components/form";
import { Empty, Notice, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { env } from "@/lib/env";
import { dateTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { serviceClient } from "@/lib/supabase/server";
import { retryProvisioning } from "../actions";
export const metadata = { title: "Provisioning" };
export default async function Operations() {
  const { db } = await requireStaff("provisioning.manage");
  const [{ data: jobs }, { data: hooks }, { data: mail }] = await Promise.all([db.from("tenant_provisioning_jobs").select("*").order("created_at", { ascending: false }).limit(50), db.from("billing_webhook_events").select("id, provider, event_type, status, attempts, error, received_at").order("received_at", { ascending: false }).limit(50),
    serviceClient().from("email_outbox").select("id, template, recipient, status, attempts, last_error, created_at").neq("status", "sent").order("created_at", { ascending: false }).limit(50)]);
  return (<><PageHeader title="Provisioning" description="Failed setups are retried automatically. Payments are never lost while that happens." /><div className="grid gap-5">
    <Panel title="Order fulfilment">{jobs?.length ? <Table head={["Created", "Status", "Attempts", "Last error", ""]}>{jobs.map((j) => <tr key={j.id}><td className="whitespace-nowrap">{dateTime(j.created_at)}</td><td><StatusBadge status={j.status} /></td><td>{j.attempts}</td><td className="text-xs text-muted">{j.last_error}</td><td>{j.status !== "succeeded" && <ActionForm action={retryProvisioning}><input type="hidden" name="order" value={j.order_id} /><Submit size="sm" variant="secondary">Retry</Submit></ActionForm>}</td></tr>)}</Table> : <Empty title="No orders yet" />}</Panel>
    <Panel title="Payment notifications">{hooks?.length ? <Table head={["Received", "Event", "Status", "Attempts", "Error"]}>{hooks.map((h) => <tr key={h.id}><td className="whitespace-nowrap">{dateTime(h.received_at)}</td><td>{h.provider} {h.event_type}</td><td><StatusBadge status={h.status} /></td><td>{h.attempts}</td><td className="text-xs text-muted">{h.error}</td></tr>)}</Table> : <Empty title="Nothing received yet" />}</Panel>
    <Panel title="Unsent email">{!env().SMTP_URL && <Notice tone="warn" title="Email isn’t connected">Messages wait here until SMTP_URL and EMAIL_FROM are set.</Notice>}{mail?.length ? <Table head={["Created", "Type", "To", "Status", "Error"]}>{mail.map((m) => <tr key={m.id}><td className="whitespace-nowrap">{dateTime(m.created_at)}</td><td>{m.template}</td><td>{m.recipient}</td><td><StatusBadge status={m.status} /></td><td className="text-xs text-muted">{m.last_error}</td></tr>)}</Table> : <p className="text-sm text-muted">All email has been sent.</p>}</Panel></div></>);
}
