import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Empty, Notice, PageHeader, Panel, SelectField } from "@/components/ui";
import { env } from "@/lib/env";
import { dateTime } from "@/lib/format";
import { getTeam } from "../../../tasks/data";
import { deleteReportMail, saveReportMail } from "../actions";
import { brandsOf, reporter } from "../data";
export const metadata = { title: "Reports by email" };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]; const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
type Mail = { id: string; brand_id: string | null; every: string; weekday: number; hour: number; readers: string[] };
export default async function ReportEmails({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await reporter(slug);
  const [brands, team, mails] = await Promise.all([brandsOf(w), getTeam(w), w.db.from("report_mails").select("id, brand_id, every, weekday, hour, readers, next_at, last_sent_at, brands(name)").eq("tenant_id", w.tenant.id).order("created_at")]); if (mails.error) throw new Error(mails.error.message);
  const fields = (m?: Mail) => { const k = m?.id ?? "new"; return <div className="space-y-4"><input type="hidden" name="slug" value={slug} />{m && <input type="hidden" name="mail" value={m.id} />}
    <div className="grid gap-4 sm:grid-cols-2"><SelectField id={`every-${k}`} label="How often" name="every" defaultValue={m?.every ?? "week"} options={[{ value: "week", label: "Every week" }, { value: "month", label: "Every month, on the 1st" }]} />
      <SelectField id={`weekday-${k}`} label="Day, for weekly reports" name="weekday" defaultValue={String(m?.weekday ?? 1)} options={DAYS.map((label, i) => ({ value: String(i + 1), label }))} />
      <SelectField id={`hour-${k}`} label="Time (India)" name="hour" defaultValue={String(m?.hour ?? 9)} options={Array.from({ length: 18 }, (_x, i) => ({ value: String(i + 5), label: clock(i + 5) }))} />
      <SelectField id={`brand-${k}`} label="Brand" name="brand" defaultValue={m?.brand_id ?? ""} placeholder="All brands" options={brands.map((b) => ({ value: b.id, label: b.name }))} /></div>
    <fieldset className="space-y-2.5"><legend className="mb-2 text-sm font-medium">Who gets it</legend>{team.options.map((p) => <label key={p.value} className="flex items-center gap-2 text-sm"><input type="checkbox" name="readers" value={p.value} defaultChecked={m ? m.readers.includes(p.value) : p.value === w.user.id} className="size-4" />{p.label}</label>)}</fieldset></div>; };
  return (
    <><Link href={`/app/${slug}/modules/analytics`} className="text-sm font-semibold text-link">Analytics</Link><div className="mt-2"><PageHeader title="Reports by email" description="Send your team the main figures every week or month. Each person sees only the brands they can open." /></div>
      {!env().SMTP_URL && <div className="mb-5"><Notice tone="warn" title="Email isn’t switched on yet">You can set reports up now. They start once Vorynto AI can send email.</Notice></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">{mails.data!.length ? mails.data!.map((m) => <Panel key={m.id} title={`${m.every === "month" ? "On the 1st of each month" : `Every ${DAYS[m.weekday - 1]}`}, ${clock(m.hour)}`} description={`${m.brands?.name ?? "All brands"}. Goes to ${m.readers.map((r) => team.name(r)).join(", ")}.`}>
          <p className="text-sm text-muted">Next one: {dateTime(m.next_at)}.{m.last_sent_at && ` Last one: ${dateTime(m.last_sent_at)}.`}</p>
          <details className="mt-4 border-t pt-4"><summary className="text-sm font-semibold text-link">Change</summary><ActionForm key={m.next_at + m.readers.join()} action={saveReportMail} className="mt-4">{fields(m)}<div className="mt-5"><Submit size="sm">Save</Submit></div></ActionForm></details>
          <ActionForm action={deleteReportMail} confirm="Stop sending this report?" className="mt-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="mail" value={m.id} /><Submit size="sm" variant="ghost">Stop sending it</Submit></ActionForm></Panel>) : <Panel><Empty title="No reports by email yet">Add one and it goes out by itself.</Empty></Panel>}</div>
        <Panel title="New report" description="Weekly ones cover Monday to Sunday. Monthly ones cover the month before."><ActionForm key={mails.data!.length} action={saveReportMail}>{fields()}<div className="mt-5"><Submit>Add report</Submit></div></ActionForm></Panel>
      </div></>
  );
}
