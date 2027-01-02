import Link from "next/link";
import { notFound } from "next/navigation";
import { Conversation, type Message } from "@/components/conversation";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { Badge, ButtonLink, Field, Notice, PageHeader, Panel, SelectField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { CATEGORY, PRIORITY, STATUS } from "@/lib/support";
import { getTeam } from "../../tasks/data";
import { rate, reply, solve } from "../actions";
export const metadata = { title: "Support ticket" };
export default async function Ticket({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ file?: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: t } = await w.db.from("support_tickets").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!t) notFound();
  const [team, messages] = await Promise.all([getTeam(w), w.db.from("support_messages").select("id, kind, body, meta, author_user_id, created_at, support_files(id, name, mime)").eq("ticket_id", id).neq("kind", "note").order("created_at").limit(500)]); if (messages.error) throw new Error(messages.error.message);
  const author = new Map(messages.data.map((m) => [m.id, m])); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="ticket" value={t.id} /></>; const done = t.status === "solved" || t.status === "closed";
  const words = (m: Message) => { const x = author.get(m.id)!.meta as { status?: string; by?: string }; const to = x.status === "open" ? "Opened again" : x.status === "waiting" ? "Waiting for you" : x.status === "solved" ? "Marked as solved" : "Closed"; return x.by === "customer" ? `${to} by ${team.name(author.get(m.id)!.author_user_id)}` : x.by === "staff" ? `${to} by Vorynto support` : to; };
  return (
    <><Link href={`/app/${slug}/support`} className="text-sm font-semibold text-link">Help and support</Link>
      <div className="mt-2"><PageHeader title={t.subject} description={`Ticket ${t.number}. ${CATEGORY[t.category as keyof typeof CATEGORY]}, ${PRIORITY[t.priority as keyof typeof PRIORITY].toLowerCase()} priority.`} action={<Badge tone={STATUS[t.status]!.tone}>{STATUS[t.status]!.customer}</Badge>} /></div>
      {(await searchParams).file === "lost" && <div className="mb-5"><Notice tone="warn" title="Your ticket was sent, but the file wasn’t">Add it again with a message below.</Notice></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel><Conversation items={messages.data} who={(m) => (m.kind === "staff" ? w.look ? "Support team" : "Vorynto support" : team.name(author.get(m.id)!.author_user_id))} words={words} />
          {t.status === "closed" ? <p className="mt-6 border-t pt-5 text-sm text-muted">This ticket is closed. <Link href={`/app/${slug}/support/new`} className="font-semibold text-link">Open a new one</Link> if you need more help.</p>
            : <ActionForm action={reply} resetOnOk className="mt-6 space-y-4 border-t pt-5">{hidden}<Field label="Your message" htmlFor="body" hint={t.status === "solved" ? "Sending a message opens this ticket again." : undefined}><textarea id="body" name="body" rows={4} required maxLength={8000} className="field" /></Field><Field label="Screenshot or PDF (optional)" htmlFor="file"><ImageInput pdf id="file" name="file" /></Field><Submit pendingLabel="Sending…">Send message</Submit></ActionForm>}</Panel>
        <div className="grid gap-5">
          {!done && <Panel title="Is it sorted?"><ActionForm action={solve}>{hidden}<Submit variant="secondary" size="sm">Mark as solved</Submit></ActionForm></Panel>}
          {done && t.replies > 0 && t.created_by === w.user.id && <Panel title="How did we do?"><ActionForm key={t.rating} action={rate} className="space-y-4">{hidden}<SelectField label="Our help was" name="rating" required placeholder="Choose one" defaultValue={t.rating ?? ""} options={[{ value: "good", label: "Good" }, { value: "bad", label: "Not good enough" }]} /><Field label="Anything to add? (optional)" htmlFor="note"><textarea id="note" name="note" rows={3} maxLength={1000} defaultValue={t.rating_note} className="field" /></Field><Submit size="sm">{t.rating ? "Change my answer" : "Send"}</Submit></ActionForm></Panel>}
          <ButtonLink href="/help-center" variant="secondary">Open the help centre</ButtonLink>
        </div>
      </div></>
  );
}
