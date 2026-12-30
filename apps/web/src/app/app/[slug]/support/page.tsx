import Link from "next/link";
import { Badge, ButtonLink, buttonClass, Empty, PageHeader, Panel, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { STATUS } from "@/lib/support";
import { getTeam } from "../tasks/data";
export const metadata = { title: "Help and support" };
export default async function Support({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const base = `/app/${w.tenant.slug}/support`;
  const [{ data, error }, team] = await Promise.all([w.db.from("support_tickets").select("id, number, subject, status, created_by, last_message_at").eq("tenant_id", w.tenant.id).order("last_message_at", { ascending: false }).limit(100), getTeam(w)]); if (error) throw new Error(error.message);
  const priority = w.feature("priority_support")?.has_access;
  return (
    <><PageHeader title="Help and support" description={priority ? "Your plan includes priority support, so your tickets go to the front of the queue." : "Find an answer, or ask our team."} action={<ButtonLink href={`${base}/new`}>Ask for help</ButtonLink>} />
      <div className="grid gap-5">
        <Panel title="Search the help centre"><form action="/help" role="search" className="flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1"><TextField label="What do you need help with?" name="q" type="search" maxLength={100} /></div><button type="submit" className={buttonClass({ variant: "secondary" })}>Search</button></form><p className="mt-4 text-sm"><Link href="/help" className="font-semibold text-link">See every article</Link></p></Panel>
        <Panel title={w.can("support.view") ? "Tickets from your company" : "Your tickets"}>{data.length ? <ul className="-my-3 divide-y">{data.map((t) => <li key={t.id}><Link href={`${base}/${t.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{t.subject}</span><span className="block text-sm text-muted">Ticket {t.number}, {t.created_by === w.user.id ? "opened by you" : team.name(t.created_by)}, last message {dateTime(t.last_message_at)}</span></span><Badge tone={STATUS[t.status]!.tone}>{STATUS[t.status]!.customer}</Badge></Link></li>)}</ul>
          : <Empty title="No tickets yet">When you ask our team something, the conversation stays here.</Empty>}</Panel>
      </div></>
  );
}
