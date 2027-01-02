import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, buttonClass, Field, PageHeader, Panel, TextField } from "@/components/ui";
import { PLACES, visitState, whenLong } from "@/lib/appointments";
import { clock, toIndia } from "@/lib/calendar";
import { dateTime } from "@/lib/format";
import { label } from "@/lib/leads";
import { UUID } from "@/lib/studio";
import { crm, getPeople } from "../../data";
import { cancelVisit, finishVisit, moveVisit } from "../actions";
import { WhenFields } from "../fields";
export const metadata = { title: "Appointment" };
export default async function Appointment({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await crm(slug); if (!UUID.test(id)) notFound();
  const [{ data: a, error }, people] = await Promise.all([w.db.from("appointments").select("id, title, name, phone, email, starts_at, ends_at, status, place_kind, place, note, host_id, lead_id, tell_customer, cancelled_by, cancel_reason, created_by, created_at, brands(name), leads(id, phone_key, consent)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(), getPeople(w)]); if (error) throw new Error(error.message); if (!a) notFound();
  const s = visitState(a), edit = w.can("leads.edit"), base = `/app/${slug}/modules/crm`, ahead = a.status === "booked" && !s.ask; const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="visit" value={a.id} /></>; const key = a.phone.replace(/[^\d+]/g, "");
  const fact = (k: string, v: React.ReactNode) => v && <div><dt className="text-muted">{k}</dt><dd className="mt-0.5 break-words whitespace-pre-line">{v}</dd></div>;
  return (
    <><Link href={`${base}/appointments`} className="text-sm font-semibold text-link">Appointments</Link><div className="mt-2"><PageHeader title={a.name} description={[a.title, a.brands?.name].filter(Boolean).join(", ")} action={<Badge tone={s.tone}>{s.label}</Badge>} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title={whenLong(a.starts_at)}>
          <div className="mb-5 flex flex-wrap gap-2">{key && a.leads?.consent !== "declined" && <a href={`tel:${key}`} className={buttonClass({ size: "sm" })}>Call</a>}{a.leads?.phone_key && a.leads.consent !== "declined" && <a href={`https://wa.me/${a.leads.phone_key}`} target="_blank" rel="noreferrer noopener" className={buttonClass({ size: "sm", variant: "secondary" })}>Open WhatsApp</a>}{a.leads && <Link href={`${base}/${a.lead_id}`} className={buttonClass({ size: "sm", variant: "secondary" })}>Open the lead</Link>}</div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">{fact("Until", clock(a.ends_at))}{fact("Who takes it", people.name(a.host_id))}{fact("How you meet", label(PLACES, a.place_kind))}{fact("Place", a.place)}{fact("Phone", a.phone)}{fact("Email", a.email)}{fact("Note", a.note)}{fact("Booked", `${dateTime(a.created_at)}, ${a.created_by ? `by ${people.name(a.created_by)}` : "by the customer"}`)}{a.status === "cancelled" && fact("Cancelled by", a.cancelled_by === "customer" ? "The customer" : "Your team")}{fact("Why", a.cancel_reason)}{fact("Emails to the customer", a.tell_customer && a.email ? "Details, a reminder the day before, and any change" : "None")}</dl>
        </Panel>
        {edit && <div className="grid gap-5">
          {(s.ask || a.status === "came" || a.status === "missed") && <Panel title={s.ask ? "How did it go?" : "Put it right"} description={s.ask ? undefined : "If this was marked wrongly."}><ActionForm key={a.status} action={finishVisit} className="space-y-4">{hidden}<Field label="What happened? (optional)" htmlFor="what"><textarea id="what" name="what" rows={3} maxLength={2000} className="field" /></Field><div className="flex flex-wrap gap-2">{a.status !== "came" && <Submit size="sm" name="came" value="yes">They came</Submit>}{a.status !== "missed" && <Submit size="sm" variant="secondary" name="came" value="no">They didn’t come</Submit>}</div></ActionForm></Panel>}
          {ahead && <><Panel title="Move it" description={a.tell_customer && a.email ? "The customer gets an email if the time changes." : "The customer isn’t told. Call or message them yourself."}><ActionForm key={`${a.starts_at}${a.host_id}`} action={moveVisit} className="space-y-3">{hidden}<WhenFields at={toIndia(a.starts_at)} minutes={Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000)} host={a.host_id ?? ""} people={people.options} /><Submit size="sm">Save the change</Submit></ActionForm></Panel>
            <Panel title="Cancel it"><ActionForm action={cancelVisit} className="space-y-3" confirm="Cancel this appointment? The time becomes free again.">{hidden}<TextField label="Why (optional)" name="reason" maxLength={300} hint="Only your team sees this." /><Submit size="sm" variant="danger">Cancel the appointment</Submit></ActionForm></Panel></>}
        </div>}
      </div></>
  );
}
