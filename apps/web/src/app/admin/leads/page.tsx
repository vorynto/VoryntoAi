import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui";
import { dateTime, humanize } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { setLeadStatus } from "../actions";
export const metadata = { title: "Website leads" };
export default async function Leads() {
  const { db } = await requireStaff("leads.view"); const { data } = await db.from("website_leads").select("*").order("created_at", { ascending: false }).limit(100);
  return (<><PageHeader title="Website leads" />{data?.length ? <ul className="grid gap-3">{data.map((l) => <li key={l.id}><Panel><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-semibold">{l.name}{l.company && <span className="font-normal text-muted">, {l.company}</span>}</p><p className="text-sm"><a href={`mailto:${l.email}`} className="text-link">{l.email}</a> {l.phone}</p></div><div className="text-right text-sm text-muted"><Badge tone={l.status === "new" ? "warn" : "neutral"}>{humanize(l.status)}</Badge><p className="mt-1">{humanize(l.kind)}, {dateTime(l.created_at)}</p></div></div>{l.message && <p className="mt-3 max-w-prose text-sm whitespace-pre-line">{l.message}</p>}{l.preferred_time && <p className="mt-2 text-sm text-muted">Prefers {l.preferred_time}</p>}
    <div className="mt-4 flex gap-2">{["contacted", "closed", "new"].filter((x) => x !== l.status).map((x) => <ActionForm key={x} action={setLeadStatus}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value={x} /><Submit size="sm" variant="secondary">Mark {x}</Submit></ActionForm>)}</div></Panel></li>)}</ul> : <Empty title="No enquiries yet">Messages from the contact and demo pages arrive here.</Empty>}</>);
}
