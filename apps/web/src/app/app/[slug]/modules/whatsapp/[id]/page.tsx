import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Badge, cx, Field, Notice, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { KIND, MODES, REASONS, sendError, windowEnds, type Mode } from "@/lib/whatsapp";
import { getTeam } from "../../../tasks/data";
import { addNote, assign, closeChat, deleteChat, makeLead, saveTags, setMode, writeAsCustomer } from "../actions";
import { approvedTemplates } from "../templates/data";
import { SendTemplate } from "../templates/send";
import { Composer } from "./composer";
export const metadata = { title: "Chat" };
const SENT: Record<string, string> = { queued: "waiting to be sent", sending: "sending", sent: "sent", delivered: "delivered", read: "read" };
export default async function Chat({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); const f = w.feature("module.whatsapp"); if (!UUID.test(id) || !f?.has_access || f.release_status === "in_development") notFound();
  const { data: c, error } = await w.db.from("whatsapp_chats").select("*, brands(name), whatsapp_numbers(id, kind, name, status, mode)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!c) notFound(); const n = c.whatsapp_numbers!;
  const [messages, quick, team, templates] = await Promise.all([w.db.from("whatsapp_messages").select("id, author, user_id, with_ai, kind, body, fact_ids, status, error, created_at").eq("chat_id", id).order("id", { ascending: false }).limit(200), w.db.from("whatsapp_quick_replies").select("id, title, body").eq("tenant_id", w.tenant.id).order("title"), getTeam(w), w.can("whatsapp.reply") ? approvedTemplates(w, { number: n.id }) : []]);
  if (messages.error ?? quick.error) throw new Error((messages.error ?? quick.error)!.message); const items = messages.data.reverse(), ids = [...new Set([...c.draft_facts, ...items.flatMap((m) => m.fact_ids)])];
  const facts = ids.length ? ((await w.db.from("knowledge_facts").select("id, title, body").in("id", ids)).data ?? []) : [], matching = facts.filter((x) => c.draft_facts.includes(x.id));
  const base = `/app/${slug}/modules/whatsapp`, name = c.name || (c.phone ? `+${c.phone}` : "Customer"), practice = n.kind === "practice", mode = (c.mode ?? n.mode) as Mode, reply = w.can("whatsapp.reply"), ends = windowEnds(c.last_in_at), late = !ends || ends < new Date(), stopped = c.opted_out_at !== null && (!c.last_in_at || c.last_in_at <= c.opted_out_at);
  const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="chat" value={c.id} /></>, mine = items.filter((m) => m.author === "person" && m.user_id === w.user.id).at(-1)?.id ?? 0;
  const who = (m: (typeof items)[number]) => (m.author === "customer" ? name : m.author === "ai" ? "Assistant" : m.author === "system" ? "Automatic message" : m.author === "note" ? `Note by ${team.name(m.user_id)}` : `${team.name(m.user_id)}${m.with_ai ? ", from a suggestion" : ""}`);
  return (
    <><AutoRefresh /><Link href={base} className="text-sm font-semibold text-link">All chats</Link>
      <div className="mt-2"><PageHeader title={name} description={[c.name && c.phone && `+${c.phone}`, c.brands?.name].filter(Boolean).join(", ")} action={<div className="flex gap-2">{practice && <Badge>Practice</Badge>}{c.status === "closed" && <Badge>Closed</Badge>}{c.opted_out_at && <Badge tone="danger">Said STOP</Badge>}</div>} /></div>
      {c.needs_person && <div className="mb-5"><Notice tone="warn" title="This customer needs a person">{REASONS[c.reason] ?? "The assistant passed this chat on"}.</Notice></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Panel>
            {messages.data.length === 200 && <p className="mb-4 text-center text-sm text-muted">Showing the latest 200 messages.</p>}
            <ol aria-label="Messages" className="space-y-3">{items.map((m) => { const from = facts.filter((x) => m.fact_ids.includes(x.id)); return (
              <li key={m.id} className={cx("w-fit max-w-[88%] min-w-0 rounded-xl px-4 py-3", m.author === "note" ? "mx-auto bg-warn-tint" : m.author === "customer" ? "bg-sunken" : "ml-auto bg-tint")}>
                <p className="text-xs text-muted"><span className="font-semibold text-ink">{who(m)}</span>, {dateTime(m.created_at)}{!["customer", "note"].includes(m.author) && !practice && m.status !== "failed" && `, ${SENT[m.status]}`}</p>
                {m.kind !== "text" && <p className="mt-1.5 text-sm italic">{KIND[m.kind] ?? "Something we can’t show"}. Open it in WhatsApp.</p>}{m.body && <p className="mt-1.5 text-sm break-words whitespace-pre-line">{m.body}</p>}
                {from.length > 0 && <p className="mt-2 text-xs text-muted">From your facts: {from.map((x) => x.title).join(", ")}</p>}{m.status === "failed" && <p className="mt-2 text-xs font-semibold text-danger">{sendError(m.error)}</p>}</li>); })}</ol>
            {c.waiting && mode === "ai" && !c.needs_person && n.status === "on" && <p role="status" className="mt-4 text-sm text-muted">The assistant is writing a reply.</p>}
            {!reply ? null : stopped ? <p className="mt-6 border-t pt-5 text-sm text-muted">They wrote STOP, so nothing more can be sent unless they write again.</p> : late ? <p className="mt-6 border-t pt-5 text-sm text-muted">{c.last_in_at ? "More than 24 hours have passed since their last message." : "They haven’t written to you yet."} {templates.length ? "You can send a template below." : <>WhatsApp lets you reply once they write, or with an <Link href={`${base}/templates`} className="text-link underline">approved template</Link>.</>}</p> : n.status === "off" ? <p className="mt-6 border-t pt-5 text-sm text-muted">This number is switched off in Settings.</p>
              : <Composer key={mine} slug={slug} chat={c.id} seen={c.last_in_id ?? 0} token={randomUUID()} draft={c.draft} quick={quick.data ?? []} />}
            {reply && !late && !stopped && !practice && ends && <p className="mt-3 text-sm text-muted">You can reply until {dateTime(ends.toISOString())}.</p>}
          </Panel>
          {reply && !c.opted_out_at && n.status === "on" && templates.length > 0 && <Panel title="Send a template" description="For when they haven’t written in the last 24 hours. One a day at most.">{<SendTemplate key={mine} slug={slug} chat={c.id} name={c.name} token={randomUUID()} templates={templates} />}</Panel>}
          {practice && reply && n.status === "on" && <Panel title="Write as the customer" description="Only in practice chats. Try STOP, or ask for a person."><ActionForm action={writeAsCustomer} resetOnOk key={c.last_in_id} className="space-y-4">{hidden}<input type="hidden" name="number" value={n.id} /><Field label="Their next message" htmlFor="as-customer"><textarea id="as-customer" name="text" rows={2} required maxLength={4000} className="field" /></Field><Submit variant="secondary" size="sm">Add message</Submit></ActionForm></Panel>}
        </div>
        <div className="space-y-5">
          <Panel title="Matching facts">{matching.length ? <dl className="space-y-3 text-sm">{matching.slice(0, 5).map((x) => <div key={x.id}><dt className="font-medium break-words">{x.title}</dt><dd className="mt-0.5 break-words whitespace-pre-line text-muted">{x.body}</dd></div>)}</dl> : <p className="text-sm text-muted">No saved fact matches their last message. <Link href={`/app/${slug}/modules/command_center/facts`} className="text-link underline">Add one</Link></p>}</Panel>
          {reply && <Panel title="This chat"><div className="space-y-5">
            <ActionForm key={mode} action={setMode} className="space-y-3">{hidden}<SelectField label="Who answers" name="mode" defaultValue={mode} hint={n.mode !== "ai" ? "To let the assistant answer by itself, change the number’s settings first." : c.needs_person || mode !== "ai" ? "The assistant stays out of this chat until you choose “Assistant answers” and then Change." : undefined} options={(Object.keys(MODES) as Mode[]).filter((m) => m !== "ai" || n.mode === "ai").map((m) => ({ value: m, label: MODES[m][0] }))} /><Submit size="sm" variant="secondary">Change</Submit></ActionForm>
            <ActionForm key={`to-${c.assigned_to}`} action={assign} className="space-y-3">{hidden}<SelectField label="Given to" name="user" defaultValue={c.assigned_to ?? ""} placeholder="Nobody" options={team.options} /><Submit size="sm" variant="secondary">Give</Submit></ActionForm>
            <ActionForm key={`tags-${c.tags.join()}`} action={saveTags} className="space-y-3">{hidden}<TextField label="Tags" name="tags" defaultValue={c.tags.join(", ")} hint="Separate them with commas." /><Submit size="sm" variant="secondary">Save tags</Submit></ActionForm></div></Panel>}
          {!practice && <Panel title="Lead">{c.lead_id ? <Link href={`/app/${slug}/modules/crm/${c.lead_id}`} className="text-sm font-semibold text-link">Open their lead</Link> : reply && w.can("leads.edit") && c.phone ? <ActionForm action={makeLead}>{hidden}<Submit size="sm" variant="secondary">Add to leads</Submit></ActionForm> : <p className="text-sm text-muted">{c.phone ? "Not a lead yet." : "They hide their phone number, so they can’t be added as a lead."}</p>}</Panel>}
          {reply && <Panel title="Add a note" description="Only your team sees notes."><ActionForm action={addNote} resetOnOk className="space-y-3">{hidden}<Field label="Note" htmlFor="note"><textarea id="note" name="body" rows={2} required maxLength={2000} className="field" /></Field><Submit size="sm" variant="secondary">Add note</Submit></ActionForm></Panel>}
          {reply && <div className="flex flex-wrap gap-2"><ActionForm action={closeChat}>{hidden}<input type="hidden" name="closed" value={c.status === "open" ? "yes" : ""} /><Submit size="sm" variant="secondary">{c.status === "open" ? "Close chat" : "Open again"}</Submit></ActionForm>{w.can("integrations.manage") && <ActionForm action={deleteChat} confirm="Delete this chat and all its messages? This can’t be undone.">{hidden}<Submit size="sm" variant="danger">Delete chat</Submit></ActionForm>}</div>}
        </div>
      </div></>
  );
}
