import Link from "next/link";
import { ButtonLink, Badge, Empty, Notice, PageHeader, Panel, ReleaseBadge, Table } from "@/components/ui";
import { emailState, share } from "@/lib/email-campaigns";
import { date, dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import Locked from "../[key]/page";
import { canSend, getTotals } from "./data";
export const metadata = { title: "Email Marketing" };
const PAGE = 30;
export default async function Emails({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug), f = w.feature("module.email"); if (!f?.has_access || f.release_status === "in_development" || !w.can("email.manage")) return <Locked params={Promise.resolve({ slug, key: "email" })} />;
  const base = `/app/${slug}/modules/email`, page = Math.min(100, Math.max(1, Number((await searchParams).page) || 1)); const people = (status: string) => w.db.from("email_contacts").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("status", status);
  const [{ data, error }, on, off, ready] = await Promise.all([w.db.from("emails").select("id, name, subject, status, follow_up, send_at, finished_at, updated_at, brands(name)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE), people("subscribed"), people("unsubscribed"), canSend(w)]); if (error) throw new Error(error.message);
  const list = data.slice(0, PAGE), totals = await getTotals(w, list.map((e) => e.id)), sends = w.feature("email_sends");
  return (
    <><PageHeader title={f.name} description="Write to people who agreed to hear from you." action={<div className="flex flex-wrap items-center gap-3"><ReleaseBadge status={f.release_status} /><ButtonLink variant="secondary" href={`${base}/people`}>People</ButtonLink><ButtonLink variant="secondary" href={`${base}/sender`}>Sender details</ButtonLink><ButtonLink href={`${base}/new`}>New email</ButtonLink></div>} />
      <div className="grid gap-5">
        {!ready && <Notice tone="warn" title="Sending isn’t connected yet">You can write emails, add people and get approval now. Our team has to connect an email service before anything can be sent.</Notice>}
        <dl className="grid gap-3 sm:grid-cols-3">{([["People you can write to", number(on.count ?? 0)], ["Asked to stop", number(off.count ?? 0)], ["Emails left this month", !sends?.has_access ? "Not in your plan" : sends.is_unlimited ? "Unlimited" : number(sends.remaining ?? 0)]] as const).map(([k, v]) => <div key={k} className="rounded-xl border bg-surface p-5"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
        <Panel title="Emails">{list.length ? <Table head={["Email", "Status", "When", "Sent", "Pressed a link", "Unsubscribed"]}>{list.map((e) => { const s = emailState(e.status), t = totals.get(e.id); return (
          <tr key={e.id}><td className="max-w-xs"><Link href={`${base}/${e.id}`} className="font-medium break-words text-link">{e.name}</Link><span className="block truncate text-muted">{e.brands?.name}{e.follow_up && ", sent by automations"}</span></td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="whitespace-nowrap">{e.status === "scheduled" ? dateTime(e.send_at!) : date(e.finished_at ?? e.updated_at)}</td><td>{t ? number(t.sent) : "—"}</td><td>{t ? share(t.clicked, t.sent) : "—"}</td><td>{t ? share(t.stopped, t.sent) : "—"}</td></tr>); })}</Table>
          : <Empty title="No emails yet">Write your first one. You can change every word before anyone sees it.</Empty>}</Panel>
        {(page > 1 || data.length > PAGE) && <div className="flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={`${base}?page=${page - 1}`}>Newer</ButtonLink> : <span />}{data.length > PAGE && <ButtonLink variant="secondary" size="sm" href={`${base}?page=${page + 1}`}>Older</ButtonLink>}</div>}
      </div></>
  );
}
