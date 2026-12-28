import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHeader, Panel, Table } from "@/components/ui";
import { humanize, money, number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
type D = { companies: number; new_companies_30d: number; users: number; status_counts: Record<string, number>; mrr_minor: number; paying: number; revenue_by_plan: { plan: string; mrr_minor: number; count: number }[]; collected_30d_minor: number; failed_payments_30d: number; needs_refund: number; provisioning_open: number; emails_failed: number; webhooks_failed: number; new_leads: number };
export default async function Overview() {
  const { db } = await requireStaff("companies.view"); const { data, error } = await db.rpc("admin_dashboard"); if (error || !data) notFound(); const d = data as unknown as D;
  const alerts = [[d.provisioning_open, "paid orders waiting to be set up", "/admin/operations"], [d.needs_refund, "payments that need a refund or review", "/admin/finance"], [d.webhooks_failed, "failed payment notifications", "/admin/operations"], [d.emails_failed, "emails that couldn’t be sent", "/admin/operations"], [d.new_leads, "new website enquiries", "/admin/leads"]].filter(([n]) => Number(n) > 0);
  const tiles = [["Monthly recurring revenue", money(d.mrr_minor)], ["Annual run rate", money(d.mrr_minor * 12)], ["Collected, last 30 days", money(d.collected_30d_minor)], ["Paying companies", number(d.paying)], ["All companies", number(d.companies)], ["New, last 30 days", number(d.new_companies_30d)], ["User accounts", number(d.users)], ["Failed payments, last 30 days", number(d.failed_payments_30d)]];
  return (<><PageHeader title="Overview" description="Recurring revenue excludes GST and counts active, past-due and grace-period plans." />
    <div className="grid gap-5">{alerts.length > 0 && <Notice tone="warn" title="Needs attention"><ul className="mt-1 space-y-1">{alerts.map(([n, l, h]) => <li key={String(l)}><Link href={String(h)} className="underline">{n} {l}</Link></li>)}</ul></Notice>}
      <dl className="grid gap-px overflow-hidden rounded-xl border bg-line sm:grid-cols-2 lg:grid-cols-4">{tiles.map(([l, v]) => <div key={l} className="bg-surface p-5"><dt className="text-sm text-muted">{l}</dt><dd className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{v}</dd></div>)}</dl>
      <div className="grid gap-5 lg:grid-cols-2"><Panel title="Revenue by plan">{d.revenue_by_plan.length ? <Table head={["Plan", "Companies", "Monthly"]}>{d.revenue_by_plan.map((r) => <tr key={r.plan}><td className="font-medium">{r.plan}</td><td>{r.count}</td><td>{money(r.mrr_minor)}</td></tr>)}</Table> : <p className="text-sm text-muted">No paying companies yet.</p>}</Panel>
        <Panel title="Subscriptions by status">{Object.keys(d.status_counts).length ? <Table head={["Status", "Companies"]}>{Object.entries(d.status_counts).map(([s, n]) => <tr key={s}><td className="font-medium">{humanize(s)}</td><td>{n}</td></tr>)}</Table> : <p className="text-sm text-muted">No subscriptions yet.</p>}</Panel></div></div></>);
}
