import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { emailContentSchema, emailProblems } from "@vorynto/poster/email";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Progress } from "@/components/progress";
import { Badge, Field, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { indiaDay, suggestTime } from "@/lib/calendar";
import { EDITABLE, emailState, share, whyPaused } from "@/lib/email-campaigns";
import { dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { aiStatus } from "../../poster_design/brief";
import { Decision } from "../../poster_design/decision";
import { askApproval, controlEmail, copyEmail, scheduleEmail, testEmail } from "../actions";
import { canSend, getGroups, getTotals } from "../data";
import { Editor, EmailPreview } from "./editor";
export const metadata = { title: "Email" };
export default async function EmailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug), edit = w.can("email.manage"), decide = w.can("approvals.decide"); if (!UUID.test(id) || !w.feature("module.email")?.has_access || !(edit || decide)) notFound();
  const { data: e, error } = await w.db.from("emails").select("*, brands(name, primary_color)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!e) notFound();
  const files = (kind: string) => w.db.from("brand_assets").select("id, name").eq("tenant_id", w.tenant.id).eq("brand_id", e.brand_id).eq("kind", kind).eq("status", "ready").order("created_at", { ascending: false }).limit(100);
  const [ready, groups, totals, sender, logos, photos, approvals, ai, bad] = await Promise.all([canSend(w), edit ? getGroups(w, e.brand_id) : [], getTotals(w, edit ? [id] : []), w.db.from("email_senders").select("address").eq("brand_id", e.brand_id).maybeSingle(), files("logo"), files("photo"),
    w.db.from("approvals").select("id, status, note, decision_note, requested_at, decided_at, decider:profiles!approvals_decided_by_fkey(full_name)").eq("entity_type", "email").eq("entity_id", id).order("requested_at", { ascending: false }).limit(5), aiStatus(w),
    e.started_at ? w.db.from("email_messages").select("id, recipient, status, error").eq("email_id", id).eq("is_test", false).in("status", ["bounced", "failed"]).order("created_at").limit(50) : null]);
  const base = `/app/${slug}/modules/email`, s = emailState(e.status), content = emailContentSchema.parse(e.content), t = totals.get(id), brand = { name: e.brands?.name ?? "", color: e.brands?.primary_color ?? null }, logo = logos.data?.[0]?.id ?? null, address = sender.data?.address ?? "";
  const pending = approvals.data?.find((a) => a.status === "pending"), last = approvals.data?.find((a) => a.status === "rejected"); const problems = emailProblems({ subject: e.subject, content }, Boolean(sender.data)), people = groups.find((g) => g.name === e.audience)?.people ?? 0, who = e.audience || "everyone who agreed", sends = w.feature("email_sends");
  const own = (extra: Record<string, string> = {}) => Object.entries({ slug, email: id, revision: e.revision, ...extra }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  const control = (action: string, label: string, confirm?: string) => <ActionForm action={controlEmail} confirm={confirm}>{own({ action })}<Submit size="sm" variant={action === "cancel" || action === "delete" ? "ghost" : "secondary"}>{label}</Submit></ActionForm>;
  const editable = edit && EDITABLE.includes(e.status), shown = <EmailPreview subject={e.subject} preview={e.preview} content={content} brand={brand} logo={logo} address={address} />;
  const side = (
    <div className="space-y-5">
      {pending && <Panel title="Waiting for approval">{pending.note && <p className="mb-3 text-sm whitespace-pre-line">{pending.note}</p>}{decide ? <Decision slug={slug} approval={pending.id} kind="email" /> : <p className="text-sm text-muted">Waiting for someone who can approve.</p>}</Panel>}
      {e.status === "changes_requested" && last && <Notice tone="warn" title={`${last.decider?.full_name || "The approver"} asked for changes`}>{last.decision_note}</Notice>}
      {edit && ["draft", "changes_requested"].includes(e.status) && <Panel title="Send for approval">{problems.length ? <><p className="text-sm text-muted">Before that:</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{problems.map((x) => <li key={x}>{x.startsWith("Fill in the sender") ? <Link href={`${base}/sender?brand=${e.brand_id}`} className="text-link underline">{x}</Link> : x}</li>)}</ul><p className="mt-2 text-sm text-muted">Save your changes to update this list.</p></>
        : <ActionForm action={askApproval} className="space-y-3">{own()}<Field label="Note (optional)" htmlFor="note"><textarea id="note" name="note" rows={2} maxLength={1000} className="field" /></Field><Submit>Send for approval</Submit></ActionForm>}</Panel>}
      {edit && e.status === "approved" && <Panel title="Send it"><p className="text-sm">To <strong>{number(people)}</strong> {people === 1 ? "person" : "people"}: {who}.{sends?.has_access && !sends.is_unlimited && ` You have ${number(sends.remaining ?? 0)} emails left this month.`}</p>
        {!ready ? <div className="mt-4"><Notice tone="warn">Our team has to connect an email service before this can be sent. Your approval is kept.</Notice></div> : <ActionForm action={scheduleEmail} className="mt-4 space-y-3" confirm={`Send this email to ${number(people)} ${people === 1 ? "person" : "people"}?`}>{own()}
          <fieldset className="space-y-2 text-sm"><legend className="sr-only">When</legend><label className="flex items-center gap-2"><input type="radio" name="when" value="now" defaultChecked className="size-4" />Now</label><label className="flex items-center gap-2"><input type="radio" name="when" value="later" className="size-4" />At this time</label><input type="datetime-local" name="at" aria-label="Date and time, India" defaultValue={suggestTime(indiaDay(new Date()))} className="field" /></fieldset><Submit disabled={!people}>Send</Submit></ActionForm>}</Panel>}
      {edit && e.status === "scheduled" && <Panel title="Scheduled"><p className="mb-4 text-sm">Goes out {dateTime(e.send_at!)} to {who}.</p>{control("pause", "Don’t send yet")}</Panel>}
      {edit && e.status === "sending" && <Panel title="Going out now"><div className="flex flex-wrap gap-2">{control("pause", "Pause")}{control("cancel", "Stop for good", "Stop this email? People who haven’t had it yet won’t get it.")}</div></Panel>}
      {edit && e.status === "paused" && <Panel title="Paused"><p className="mb-4 text-sm">{whyPaused(e.failure)}</p><div className="flex flex-wrap gap-2">{control("resume", "Continue")}{control("cancel", "Stop for good", "Stop this email? People who haven’t had it yet won’t get it.")}</div></Panel>}
      {edit && ready && !problems.length && e.status !== "writing" && <Panel title="Try it"><ActionForm action={testEmail}>{own()}<Submit size="sm" variant="secondary">Send me a test</Submit></ActionForm><p className="mt-2 text-sm text-muted">Goes only to {w.user.email}. Not counted.</p></Panel>}
      {edit && e.status !== "writing" && <div className="flex flex-wrap gap-2"><ActionForm action={copyEmail}>{own({ key: randomUUID() })}<Submit size="sm" variant="ghost">Make a copy</Submit></ActionForm>{!e.started_at && !["scheduled", "paused"].includes(e.status) && control("delete", "Delete", "Delete this email?")}</div>}
      {e.made_with && e.made_with !== "rules" && editable && <p className="px-1 text-sm text-muted">Written by AI. It can make mistakes, so check every line.</p>}
    </div>);
  return (
    <><p className="mb-3 text-sm"><Link href={edit ? base : `/app/${slug}/approvals`} className="text-link underline">{edit ? "Email Marketing" : "Approvals"}</Link></p><PageHeader title={e.name} description={brand.name} action={<Badge tone={s.tone}>{s.label}</Badge>} />
      {e.status === "writing" ? <Progress url={`/api/emails/${id}`} title="Writing your email" workerOnline={ai.worker_online} offline="The writing service isn’t running at the moment. Your request is saved and will start when it’s back. If it can’t start within 12 hours, it’s stopped and not counted." /> : <>
        {e.failure && e.status === "draft" && <div className="mb-5"><Notice tone="warn">AI couldn’t write this one, so it has your own words. No credit was used.</Notice></div>}
        {t && <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">{([["Sent", `${number(t.sent)} of ${number(t.people)}`], ["Couldn’t be delivered", number(t.bounced + t.failed)], ["Left out", number(t.skipped)], ["Pressed a link", `${number(t.clicked)} (${share(t.clicked, t.sent)})`], ["Unsubscribed", `${number(t.stopped)} (${share(t.stopped, t.sent)})`]] as const).map(([k, v]) => <div key={k} className="rounded-xl border bg-surface p-4"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{v}</dd></div>)}</dl>}
        {editable ? <Editor key={id} slug={slug} email={id} revision={e.revision} name={e.name} subject={e.subject} preview={e.preview} audience={e.audience} content={content} brand={brand} logo={logo} address={address} photos={photos.data ?? []} groups={groups} reviewed={["in_review", "approved"].includes(e.status)}>{side}</Editor> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]"><div className="min-w-0 space-y-4"><p><span className="text-sm text-muted">Subject</span><br /><strong className="break-words">{e.subject}</strong></p>{shown}
          {t && <p className="text-sm text-muted">“Sent” means the receiving service accepted it. Some mail programs open links by themselves to check them, so the number who pressed a link can be too high.</p>}
          {bad?.data && bad.data.length > 0 && <Panel title="Couldn’t be delivered"><Table head={["Address", "Why"]}>{bad.data.map((m) => <tr key={m.id}><td className="break-all">{m.recipient}</td><td>{m.status === "bounced" ? "The address doesn’t accept mail. Taken off the list." : m.error === "unsure" ? "We can’t tell whether it arrived, so it wasn’t sent again." : "The mail service refused it."}</td></tr>)}</Table></Panel>}</div>{side}</div>}</>}
      {["scheduled", "sending"].includes(e.status) && <AutoRefresh />}</>
  );
}
