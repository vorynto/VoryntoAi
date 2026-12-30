import Link from "next/link";
import { notFound } from "next/navigation";
import { Conversation, type Message } from "@/components/conversation";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Badge, Field, PageHeader, Panel, SelectField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { CATEGORY, PRIORITY, replyDue, STATUS } from "@/lib/support";
import { choices } from "@/lib/tasks";
import { answer, updateTicket } from "../actions";
export const metadata = { title: "Support ticket" };
export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const s = await requireStaff("support.manage"); if (!UUID.test(id)) notFound();
  const { data: t } = await s.db.from("support_tickets").select("*, tenants(id, name)").eq("id", id).maybeSingle(); if (!t) notFound();
  const [messages, team] = await Promise.all([s.db.from("support_messages").select("id, kind, body, meta, author_user_id, created_at, support_files(id, name, mime), profiles(full_name, email)").eq("ticket_id", id).order("created_at").limit(500), s.db.rpc("admin_support_team")]); const bad = messages.error ?? team.error; if (bad) throw new Error(bad.message);
  const all = new Map(messages.data!.map((m) => [m.id, m])); const name = (m: Message) => { const p = all.get(m.id)!.profiles; return p?.full_name || p?.email || "Someone who left"; }; const staff = (u: string) => team.data!.find((x) => x.id === u)?.name ?? "someone who left";
  const words = (m: Message) => { const x = all.get(m.id)!.meta as Record<string, string | null>; const by = x.by === "system" ? "" : ` by ${name(m)}`;
    return x.status ? `${x.status === "open" ? "Opened again" : STATUS[x.status]!.staff}${by}` : "assigned_to" in x ? `${x.assigned_to ? `Given to ${staff(x.assigned_to)}` : "Given to nobody"}${by}` : `Now ${PRIORITY[x.priority as keyof typeof PRIORITY]?.toLowerCase()} priority, ${CATEGORY[x.category as keyof typeof CATEGORY]?.toLowerCase()}${by}`; };
  const due = replyDue(t.reply_due_at), first = messages.data!.find((m) => m.kind === "customer")?.profiles; const hidden = <><input type="hidden" name="ticket" value={t.id} /><input type="hidden" name="tenant" value={t.tenant_id} /></>;
  const fact = (k: string, v: React.ReactNode) => v && <div><dt className="text-muted">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>;
  return (
    <><Link href="/admin/support" className="text-sm font-semibold text-link">Support tickets</Link>
      <div className="mt-2"><PageHeader title={t.subject} description={`Ticket ${t.number}`} action={<div className="flex flex-wrap items-center gap-2">{due && <span className={due.late ? "text-sm font-semibold text-danger" : "text-sm text-muted"}>{due.text}</span>}{t.has_priority && <Badge tone="good">Priority support</Badge>}<Badge tone={STATUS[t.status]!.tone}>{STATUS[t.status]!.staff}</Badge></div>} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel><Conversation items={messages.data!} who={(m) => (m.kind === "note" ? `${name(m)}, note for staff only` : m.kind === "staff" ? `${name(m)}, support` : name(m))} words={words} />
          <ActionForm action={answer} resetOnOk className="mt-6 space-y-4 border-t pt-5">{hidden}<Field label="Your message" htmlFor="body"><textarea id="body" name="body" rows={6} required maxLength={8000} className="field" /></Field><Field label="Screenshot or PDF (optional)" htmlFor="file"><ImageInput pdf id="file" name="file" /></Field>
            <SelectField label="What this is" name="then" defaultValue={t.status === "closed" ? "note" : "waiting"} options={[...(t.status === "closed" ? [] : [{ value: "waiting", label: "A reply. The customer answers next" }, { value: "solved", label: "A reply that solves it" }, { value: "open", label: "A reply, and we’ll write again" }]), { value: "note", label: "A note only staff can see" }]} /><Submit pendingLabel="Sending…">Send</Submit></ActionForm></Panel>
        <div className="grid gap-5">
          <Panel title="Handling"><ActionForm key={t.updated_at} action={updateTicket} className="space-y-4">{hidden}<SelectField label="Who handles it" name="assigned_to" placeholder="Nobody yet" defaultValue={t.assigned_to ?? ""} options={team.data!.map((x) => ({ value: x.id, label: x.id === s.user.id ? `${x.name} (you)` : x.name }))} /><SelectField label="Status" name="status" defaultValue={t.status} options={Object.entries(STATUS).map(([value, v]) => ({ value, label: v.staff }))} /><SelectField label="Priority" name="priority" defaultValue={t.priority} options={choices(PRIORITY)} /><SelectField label="About" name="category" defaultValue={t.category} options={choices(CATEGORY)} /><Submit size="sm">Save</Submit></ActionForm></Panel>
          <Panel title="Customer"><dl className="space-y-4 text-sm">{fact("Company", s.can("companies.view") ? <Link href={`/admin/companies/${t.tenant_id}`} className="font-semibold text-link">{t.tenants?.name}</Link> : t.tenants?.name)}{fact("Opened by", first && `${first.full_name || "No name"}, ${first.email}`)}{fact("Opened", dateTime(t.created_at))}{fact("First reply", t.first_replied_at && dateTime(t.first_replied_at))}{fact("Rating", t.rating && `${t.rating === "good" ? "Good" : "Not good enough"}${t.rating_note ? `: ${t.rating_note}` : ""}`)}</dl></Panel>
        </div>
      </div></>
  );
}
