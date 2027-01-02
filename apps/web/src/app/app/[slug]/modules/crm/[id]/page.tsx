import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, buttonClass, Field, Notice, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { visitState } from "@/lib/appointments";
import { indiaDay, toIndia } from "@/lib/calendar";
import { dateTime, money } from "@/lib/format";
import { CONSENT, CONTACT, FIELDS, HEAT, heat, label, SCORE_REASONS, SOURCES } from "@/lib/leads";
import { UUID } from "@/lib/studio";
import { approvedTemplates } from "../../whatsapp/templates/data";
import { SendTemplate } from "../../whatsapp/templates/send";
import { due } from "@/lib/tasks";
import { assignLead, deleteLead, logActivity, moveLead, planFollowUp, updateLead } from "../actions";
import { crm, getPeople, getStages, scoresOf } from "../data";
import { bookVisit } from "../appointments/actions";
import { VisitFields } from "../appointments/fields";
import { LeadFields } from "../lead-fields";
import { MoveForm } from "../move-form";
export const metadata = { title: "Lead" };
type Meta = Record<string, string | string[] | null | undefined>;
export default async function LeadPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ existing?: string }> }) {
  const { slug, id } = await params; const w = await crm(slug); if (!UUID.test(id)) notFound();
  const { data: l } = await w.db.from("leads").select("*, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!l) notFound();
  const [visits, tasks, stages, people, history] = await Promise.all([w.db.from("appointments").select("id, title, starts_at, ends_at, status, host_id").eq("lead_id", id).eq("tenant_id", w.tenant.id).order("starts_at", { ascending: false }).limit(20), w.db.from("tasks").select("id, title, due_day, status, assigned_to").eq("lead_id", id).eq("tenant_id", w.tenant.id).order("status", { ascending: false }).order("due_day").limit(20), getStages(w), getPeople(w), w.db.from("lead_activities").select("*").eq("lead_id", id).order("id", { ascending: false }).limit(200)]); if (history.error ?? visits.error) throw new Error((history.error ?? visits.error)!.message);
  const chat = w.feature("module.whatsapp"), templates = l.phone_key && l.consent !== "declined" && chat?.has_access && chat.release_status !== "in_development" && w.can("whatsapp.view") && w.can("whatsapp.reply") ? await approvedTemplates(w, { brand: l.brand_id }) : [];
  const points = (await scoresOf(w, [id]))?.get(id); const why = points === undefined ? [] : ((await w.db.rpc("why_lead_score", { p_lead: id })).data ?? []);
  const base = `/app/${slug}/modules/crm`; const edit = w.can("leads.edit"), manage = w.can("leads.manage"); const stage = stages.find((s) => s.id === l.stage_id)!; const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="lead" value={l.id} /></>; const no = l.consent === "declined";
  const words = (kind: string, m: Meta): string => {
    const t = (k: string) => String(m[k] ?? "");
    switch (kind) {
      case "appointment": { const who = m.by === "customer" ? "They" : "", at = `“${t("title")}” for ${dateTime(t("at"))}`; return m.event === "moved" ? `${who ? "They moved" : "Moved"} “${t("title")}” to ${dateTime(t("at"))}` : m.event === "given" ? `Gave ${at} to a colleague` : m.event === "missed" ? `Didn’t come to “${t("title")}” on ${dateTime(t("at"))}` : m.event === "cancelled" ? `${who ? "They cancelled" : "Cancelled"} “${t("title")}” on ${dateTime(t("at"))}` : `${who ? "They booked" : "Booked"} ${at}`; }
      case "meeting": return m.event ? `Came to “${t("title")}” on ${dateTime(t("at"))}` : label(CONTACT, kind);
      case "created": return (m.imported ? "Imported" : m.through ? `Arrived through “${t("through")}”` : m.booking ? `Arrived through the booking page “${t("form")}”` : m.form ? `Sent the form “${t("form")}”` : `Added. Came from: ${label(SOURCES, t("source"))}`) + (m.rule ? `. Shared by the rule “${t("rule")}”` : "");
      case "enquiry": return m.source === "whatsapp" ? "Wrote on WhatsApp" : `${m.booking ? "Booked again" : "Enquired again"} through “${t("form")}”${m.name && m.name !== l.name ? `, as ${t("name")}` : ""}${m.interest ? `, about ${t("interest")}` : ""}`;
      case "stage": return `Moved from ${t("from")} to ${t("to")}`; case "assigned": return m.to ? `Given to ${people.name(t("to"))}` : "Owner removed";
      case "follow_up": return m.at ? `Planned a follow-up for ${dateTime(t("at"))}` : "Removed the follow-up"; case "consent": return `Consent changed to “${label(CONSENT, t("to"))}”`;
      case "edited": return `Changed ${(m.fields as string[]).map((k) => (k === "value_minor" ? "value" : k === "source" ? "where they came from" : label(FIELDS, k).toLowerCase())).join(", ")}`; case "note": return "Note"; default: return label(CONTACT, kind);
    }
  };
  const fact = (k: string, v: React.ReactNode) => v && <div><dt className="text-muted">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>;
  return (
    <><Link href={base} className="text-sm font-semibold text-link">Leads</Link>
      <div className="mt-2"><PageHeader title={l.name} description={[l.interest, l.brands?.name].filter(Boolean).join(", ")} action={<Badge tone={stage.kind === "won" ? "good" : stage.kind === "lost" ? "danger" : "neutral"}>{stage.name}</Badge>} /></div>
      <div className="mb-5 space-y-3 empty:hidden">{(await searchParams).existing && <Notice title="This person was already a lead">We opened theirs instead of making a second one. Nothing you typed was saved, so add anything new below.</Notice>}{no && <Notice tone="warn">This person asked not to be contacted.</Notice>}</div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">
          <Panel title="Details">
            {!no && <div className="mb-5 flex flex-wrap gap-2">{l.phone_key && <><a href={`tel:+${l.phone_key}`} className={buttonClass({ size: "sm" })}>Call</a><a href={`https://wa.me/${l.phone_key}`} target="_blank" rel="noreferrer noopener" className={buttonClass({ size: "sm", variant: "secondary" })}>Open WhatsApp</a></>}{l.email && <a href={`mailto:${encodeURIComponent(l.email)}`} className={buttonClass({ size: "sm", variant: "secondary" })}>Email</a>}</div>}
            <dl className="grid gap-4 text-sm sm:grid-cols-2">{fact("Phone", l.phone)}{fact("Email", l.email)}{fact("City", l.city)}{fact("Value", l.value_minor !== null && money(l.value_minor))}{fact("Came from", label(SOURCES, l.source))}{fact("Campaign", [l.campaign, l.ad_set, l.ad].filter(Boolean).join(" / "))}{fact("Consent", <>{label(CONSENT, l.consent)}{l.consent_at && <span className="text-muted">, {dateTime(l.consent_at)}</span>}</>)}{fact("Arrived", dateTime(l.created_at))}{fact("Reason lost", l.lost_reason)}</dl>
            {edit && <details className="mt-5 border-t pt-4"><summary className="text-sm font-semibold text-link">Edit details</summary><ActionForm key={l.version} action={updateLead} className="mt-4 space-y-5">{hidden}<input type="hidden" name="version" value={l.version} /><LeadFields v={l} /><Submit size="sm">Save details</Submit></ActionForm></details>}
          </Panel>
          <Panel title="History">
            {edit && <ActionForm action={logActivity} resetOnOk className="mb-6 space-y-3 border-b pb-6">{hidden}<SelectField label="What happened" name="kind" defaultValue="call" options={Object.entries(CONTACT).map(([value, l]) => ({ value, label: l }))} /><Field label="Notes" htmlFor="body"><textarea id="body" name="body" rows={3} maxLength={2000} className="field" /></Field>{l.follow_up_at && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="done" defaultChecked className="size-4" />This was the planned follow-up</label>}<Submit size="sm">Add to history</Submit></ActionForm>}
            <ol className="space-y-5 text-sm">{history.data!.map((a) => <li key={a.id} className="border-l-2 pl-4"><p className="font-medium break-words">{words(a.kind, a.meta as Meta)}</p>{a.body && <p className="mt-1 break-words whitespace-pre-line">{a.body}</p>}<p className="mt-1 text-muted">{dateTime(a.created_at)}{a.actor_user_id ? `, ${people.name(a.actor_user_id)}` : (a.meta as Meta).automation ? `, by the automation “${String((a.meta as Meta).automation)}”` : ""}</p></li>)}</ol>
          </Panel>
        </div>
        <div className="grid gap-5">
          <Panel title="Next follow-up">{l.follow_up_at && <p className="mb-4 text-sm"><span className={Date.parse(l.follow_up_at) <= new Date().getTime() ? "font-semibold text-warn" : "font-semibold"}>{dateTime(l.follow_up_at)}</span>{l.follow_up_note && <span className="mt-1 block break-words">{l.follow_up_note}</span>}</p>}
            {edit && stage.kind === "open" ? <ActionForm key={l.follow_up_at} action={planFollowUp} className="space-y-3">{hidden}<TextField label="When" name="at" type="datetime-local" defaultValue={l.follow_up_at ? toIndia(l.follow_up_at) : undefined} hint="India time. The lead’s owner is told when it’s due." /><TextField label="What to do" name="note" maxLength={300} defaultValue={l.follow_up_note} /><div className="flex flex-wrap gap-2"><Submit size="sm">{l.follow_up_at ? "Change it" : "Plan it"}</Submit>{l.follow_up_at && <Submit size="sm" variant="ghost" name="clear" value="1">Remove</Submit>}</div></ActionForm> : !l.follow_up_at && <p className="text-sm text-muted">{stage.kind === "open" ? "Nothing planned." : "This lead is closed."}</p>}</Panel>
          <Panel title="Appointments">{visits.data!.length ? <ul className="-my-2 divide-y text-sm">{visits.data!.map((v) => { const s = visitState(v); return <li key={v.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5"><Link href={`${base}/appointments/${v.id}`} className="min-w-0 font-medium break-words hover:text-link">{v.title}<span className="block font-normal text-muted">{dateTime(v.starts_at)}, {people.name(v.host_id)}</span></Link><Badge tone={s.tone}>{s.label}</Badge></li>; })}</ul> : <p className="text-sm text-muted">None yet.</p>}
            {edit && stage.kind === "open" && <details className="mt-4 border-t pt-4"><summary className="text-sm font-semibold text-link">Book an appointment</summary><ActionForm key={visits.data![0]?.id} action={bookVisit} className="mt-4 space-y-3">{hidden}<VisitFields people={people.options} host={l.assigned_to ?? w.user.id} email={no ? "" : l.email} /><Submit size="sm">Book it</Submit></ActionForm></details>}</Panel>
          {templates.length > 0 && <Panel title="Write first on WhatsApp" description={l.consent === "granted" ? "They agreed to hear from you." : undefined}>{l.consent === "granted" ? <SendTemplate slug={slug} lead={l.id} name={l.name} token={randomUUID()} templates={templates} /> : <p className="text-sm text-muted">Only for people who agreed to hear from you. Ask them first, then mark it under Details.</p>}</Panel>}
          {points !== undefined && <Panel title="Score"><p className="flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums">{points}</span><span className="text-sm text-muted">of 100, {HEAT[heat(points)].name.toLowerCase()}</span></p><dl className="mt-3 space-y-1 text-sm">{why.map((x) => <div key={x.reason} className="flex justify-between gap-3"><dt>{SCORE_REASONS[x.reason] ?? x.reason}</dt><dd className="tabular-nums">{x.points > 0 ? `+${x.points}` : `−${-x.points}`}</dd></div>)}</dl><p className="mt-3 text-xs text-muted">Worked out from fixed rules, not by AI. Updated every day.</p></Panel>}
          <Panel title="Tasks" action={edit && w.can("tasks.edit") && <Link href={`/app/${slug}/tasks/new?lead=${l.id}`} className="text-sm font-semibold text-link">Add task</Link>}>{tasks.data?.length ? <ul className="-my-2 divide-y text-sm">{tasks.data.map((t) => { const d = due(t.due_day, indiaDay(new Date())); return <li key={t.id} className="py-2.5"><Link href={`/app/${slug}/tasks/${t.id}`} className={t.status === "done" ? "text-muted line-through" : "font-medium hover:text-link"}>{t.title}</Link><span className="block text-muted">{[people.name(t.assigned_to), t.status !== "done" && d?.text].filter(Boolean).join(", ")}</span></li>; })}</ul> : <p className="text-sm text-muted">No tasks for this lead.</p>}</Panel>
          {edit && <Panel title="Stage"><MoveForm key={l.stage_id} action={moveLead} slug={slug} lead={l.id} stages={stages} current={l.stage_id} /></Panel>}
          <Panel title="Owner">{edit && manage ? <ActionForm key={l.assigned_to} action={assignLead} className="space-y-3">{hidden}<SelectField label="Who follows up" name="assigned_to" defaultValue={l.assigned_to ?? ""} placeholder="Nobody" options={people.options} /><Submit size="sm">Change owner</Submit></ActionForm>
            : <><p className="text-sm">{people.name(l.assigned_to)}</p>{edit && !l.assigned_to && <ActionForm action={assignLead} className="mt-3">{hidden}<input type="hidden" name="assigned_to" value={w.user.id} /><Submit size="sm">Take this lead</Submit></ActionForm>}</>}</Panel>
          {manage && <ActionForm action={deleteLead} confirm="Delete this person’s details and history for good? This can’t be undone.">{hidden}<Submit size="sm" variant="danger">Delete this lead</Submit></ActionForm>}
        </div>
      </div></>
  );
}
