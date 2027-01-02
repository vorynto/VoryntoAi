import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { dayName, indiaDay } from "@/lib/calendar";
import { crm, getPeople } from "../../data";
import { addDaysOff, deleteDaysOff } from "../actions";
export const metadata = { title: "Days off" };
export default async function DaysOff({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.edit"), manage = w.can("leads.manage"), today = indiaDay(new Date());
  const [people, off] = await Promise.all([getPeople(w), w.db.from("booking_days_off").select("id, user_id, from_day, to_day, reason").eq("tenant_id", w.tenant.id).gte("to_day", today).order("from_day").limit(500)]); if (off.error) throw new Error(off.error.message);
  return (
    <><Link href={`/app/${slug}/modules/crm/appointments`} className="text-sm font-semibold text-link">Appointments</Link><div className="mt-2"><PageHeader title="Days off" description="Booking pages don’t offer these days. Appointments already booked stay until someone moves them." /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel>{off.data.length ? <ul className="-my-3 divide-y">{off.data.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0"><span className="block font-medium">{dayName(o.from_day)}{o.to_day !== o.from_day && ` to ${dayName(o.to_day)}`}</span><span className="block break-words text-muted">{[o.user_id ? people.name(o.user_id) : "Everyone", o.reason].filter(Boolean).join(", ")}</span></span>{(manage || o.user_id === w.user.id) && <ActionForm action={deleteDaysOff}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="off" value={o.id} /><Submit size="sm" variant="ghost" aria-label={`Remove ${dayName(o.from_day)}`}>Remove</Submit></ActionForm>}</li>)}</ul> : <Empty title="No days off planned">Add holidays and leave, so nobody books them.</Empty>}</Panel>
        <Panel title="Add days off"><ActionForm action={addDaysOff} resetOnOk className="space-y-4"><input type="hidden" name="slug" value={slug} />{manage ? <SelectField label="Who" name="who" placeholder="Everyone" defaultValue="" options={people.options} /> : <input type="hidden" name="who" value={w.user.id} />}<TextField label="First day" name="from" type="date" min={today} required /><TextField label="Last day (optional)" name="to" type="date" min={today} /><TextField label="Reason (optional)" name="reason" maxLength={120} placeholder="Pongal" hint="Your team sees this. Customers don’t." /><Submit>Add</Submit></ActionForm></Panel>
      </div></>
  );
}
