import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Field, Notice, PageHeader, Panel } from "@/components/ui";
import { REASONS } from "@/app/p/[slug]/report/reasons";
import { dateTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { reviewPage } from "../actions";
export const metadata = { title: "Reported pages" };
type Row = { page: string; name: string; address: string; company: string; live: boolean; taken_down: string | null; note: string | null; open: number; reports: { id: string; reason: string; details: string; email: string | null; status: string; note: string | null; created_at: string }[] };
const STATE: Record<string, string> = { open: "Waiting", kept: "Page kept", taken_down: "Taken down" };
export default async function Reported() {
  const s = await requireStaff("pages.review"), { data, error } = await s.db.rpc("page_report_queue"); if (error) throw new Error(error.message); const rows = data as unknown as Row[];
  const form = (r: Row, options: [string, string, "primary" | "secondary" | "danger"][]) => <ActionForm action={reviewPage} className="mt-4 space-y-3 border-t pt-4"><input type="hidden" name="page" value={r.page} /><Field label="Your reason" hint={r.taken_down ? "Kept in the audit log." : "Kept in the audit log. If you take the page down, the company reads it too."} htmlFor={`note-${r.page}`}><textarea id={`note-${r.page}`} name="note" rows={2} required minLength={10} maxLength={1000} className="field" aria-describedby={`note-${r.page}-hint`} /></Field>
    <div className="flex flex-wrap gap-2">{options.map(([value, label, variant]) => <Submit key={value} size="sm" variant={variant} name="do" value={value}>{label}</Submit>)}</div></ActionForm>;
  return <><PageHeader title="Reported pages" description="Landing pages that visitors told us about. Open each one and judge it yourself: a report can be wrong, or come from a competitor." />
    {rows.length ? <ul className="grid gap-[18px]">{rows.map((r) => <li key={r.page}><Panel title={r.name} description={r.company} action={<Badge tone={r.taken_down ? "danger" : r.open ? "warn" : "neutral"}>{r.taken_down ? "Taken down" : r.open ? `${r.open} waiting` : "Checked"}</Badge>}>
      {r.live ? <p className="text-sm"><a href={`/p/${r.address}`} target="_blank" rel="noreferrer noopener" className="font-semibold text-link">Open the page</a> <span className="text-muted">/p/{r.address}</span></p> : <p className="text-sm text-muted">/p/{r.address} isn’t online.</p>}
      {r.taken_down && <div className="mt-4"><Notice tone="warn" title={`Taken down ${dateTime(r.taken_down)}`}>{r.note}</Notice></div>}
      <ul className="mt-4 divide-y border-t">{r.reports.map((x) => <li key={x.id} className="py-3 text-sm"><p className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{REASONS[x.reason] ?? x.reason}</span><span className="text-muted">{dateTime(x.created_at)}, {STATE[x.status]}</span></p><p className="mt-1 break-words whitespace-pre-line">{x.details}</p>{x.email && <p className="mt-1"><a href={`mailto:${x.email}`} className="text-link">{x.email}</a></p>}{x.note && <p className="mt-1 text-muted">Our reason: {x.note}</p>}</li>)}</ul>
      {r.taken_down ? form(r, [["allow", "Let them publish it again", "secondary"]]) : r.open > 0 && form(r, [["keep", "Keep the page", "secondary"], ["take_down", "Take the page down", "danger"]])}</Panel></li>)}</ul> : <Empty title="No reports">Every landing page has a link to report it. What visitors send arrives here.</Empty>}</>;
}
