import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, cx, Notice, PageHeader, Panel, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { BLOCKERS, LANGUAGES, OUTCOMES, SPEECH, talkTime } from "@/lib/voice";
import { deleteCall, hangUp, speak } from "../actions";
import { ReadAloud } from "./aloud";
export const metadata = { title: "Practice call" };
export default async function Call({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); const f = w.feature("module.voice"); if (!UUID.test(id) || !f?.has_access || f.release_status === "in_development") notFound();
  const [{ data: c, error }, lines] = await Promise.all([w.db.from("voice_calls").select("*, brands(name), leads(id, name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(), w.db.from("voice_lines").select("id, who, body, fact_ids").eq("call_id", id).order("id").limit(500)]);
  if (error ?? lines.error) throw new Error((error ?? lines.error)!.message); if (!c) notFound(); const said = lines.data!, last = said.findLast((l) => l.who === "assistant"), ids = [...new Set(said.flatMap((l) => l.fact_ids))];
  const facts = ids.length ? ((await w.db.from("knowledge_facts").select("id, title").in("id", ids)).data ?? []) : [];
  const live = c.status === "live", manage = w.can("calls.manage"), hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="call" value={c.id} /></>, answers = c.answers as { question: string; answer: string }[], base = `/app/${slug}/modules/voice`;
  return (
    <>{live && c.waiting && <AutoRefresh every={1500} />}<Link href={base} className="text-sm font-semibold text-link">All calls</Link>
      <div className="mt-2"><PageHeader title={c.direction === "in" ? "Someone calls you" : c.leads ? `Calling ${c.leads.name}` : "The assistant calls"} description={[c.brands?.name, dateTime(c.created_at)].filter(Boolean).join(", ")} action={<div className="flex gap-2"><Badge>Practice</Badge><Badge tone={live ? "good" : undefined}>{live ? "On the call" : OUTCOMES[c.outcome!]}</Badge></div>} /></div>
      {c.leads && <div className="mb-5">{c.blocked_by.length ? <Notice tone="warn" title="A real call wouldn’t have been allowed">{c.blocked_by.map((b) => BLOCKERS[b]).filter(Boolean).join(" ")}</Notice> : <Notice title="A real call would have been allowed">They agreed to be contacted, aren’t on your do-not-call list, and it was within your calling hours.</Notice>}</div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel><div className="mb-4 flex flex-wrap items-start justify-between gap-3">{last ? <ReadAloud line={last.id} text={last.body} lang={SPEECH[c.language] ?? "en-IN"} language={LANGUAGES[c.language] ?? "English"} /> : <span />}<p className="text-sm text-muted">About {talkTime(c.seconds)} of talking</p></div>
          <ol aria-label="What was said" aria-live="polite" className="space-y-3">{said.map((l) => <li key={l.id} className={cx("w-fit max-w-[88%] min-w-0 rounded-xl px-4 py-3", l.who === "caller" ? "ml-auto bg-sunken" : "bg-tint")}><p className="text-xs font-semibold">{l.who === "caller" ? (c.direction === "in" ? "Caller" : (c.leads?.name ?? "Person called")) : "Assistant"}</p><p className="mt-1 text-sm break-words whitespace-pre-line">{l.body}</p>{l.fact_ids.length > 0 && <p className="mt-2 text-xs text-muted">From your facts: {facts.filter((x) => l.fact_ids.includes(x.id)).map((x) => x.title).join(", ") || "one that has since been deleted"}</p>}</li>)}</ol>
          {live && c.waiting && <p role="status" className="mt-4 text-sm text-muted">The assistant is thinking. If this takes over half a minute, say something and it carries on without AI.</p>}
          {live && manage ? <div className="mt-6 space-y-4 border-t pt-5"><ActionForm key={c.last_line} action={speak} className="flex flex-wrap items-end gap-3">{hidden}<input type="hidden" name="seen" value={c.last_line ?? 0} /><div className="min-w-52 flex-1"><TextField label={c.direction === "in" ? "What the caller says" : "What they say"} name="text" required maxLength={500} autoComplete="off" autoFocus /></div><Submit pendingLabel="Speaking…">Say it</Submit></ActionForm><ActionForm action={hangUp}>{hidden}<Submit size="sm" variant="danger">Hang up</Submit></ActionForm></div>
            : !live && <p className="mt-6 border-t pt-5 text-sm text-muted">The call has ended.</p>}</Panel>
        <div className="space-y-5">
          <Panel title="Answers">{answers.length ? <dl className="space-y-3 text-sm">{answers.map((x, i) => <div key={i}><dt className="text-muted">{x.question}</dt><dd className="mt-0.5 font-medium break-words">{x.answer}</dd></div>)}</dl> : <p className="text-sm text-muted">{c.questions.length ? "None yet." : "This assistant has no questions to ask."}</p>}</Panel>
          {c.to_follow_up.length > 0 && <Panel title="For your team to answer"><ul className="list-disc space-y-1.5 pl-5 text-sm">{c.to_follow_up.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul></Panel>}
          {c.leads && <Panel title="Lead"><Link href={`/app/${slug}/modules/crm/${c.leads.id}`} className="text-sm font-semibold text-link">Open {c.leads.name}</Link><p className="mt-2 text-sm text-muted">Practice calls are never added to a lead’s history.</p></Panel>}
          {manage && <div className="flex flex-wrap items-start gap-2"><ButtonLink size="sm" variant="secondary" href={`${base}/setup?brand=${c.brand_id}`}>Change what it says</ButtonLink><ActionForm action={deleteCall} confirm="Delete this practice call?">{hidden}<Submit size="sm" variant="ghost">Delete call</Submit></ActionForm></div>}
        </div>
      </div></>
  );
}
