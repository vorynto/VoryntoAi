import { Empty, Notice, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { date, dateTime, money } from "@/lib/format";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "Finance" };
export default async function Finance() {
  const { db } = await requireStaff("finance.view"); const [{ data: payments }, { data: invoices }] = await Promise.all([db.from("payments").select("*").order("created_at", { ascending: false }).limit(100), db.from("invoices").select("id, number, issued_at, total_minor, tax_minor, currency, tenants(name)").order("issued_at", { ascending: false }).limit(100)]);
  const review = payments?.filter((p) => ["duplicate", "amount_mismatch"].includes(p.status)) ?? [];
  return (<><PageHeader title="Finance" description="The latest 100 payments and invoices." /><div className="grid gap-5">{review.length > 0 && <Notice tone="danger" title={`${review.length} payment${review.length > 1 ? "s need" : " needs"} a refund or review`}>These were charged but didn’t activate anything. Refund them in the payment gateway’s dashboard: {review.map((p) => p.provider_payment_id).join(", ")}</Notice>}
    <Panel title="Payments">{payments?.length ? <Table head={["When", "Amount", "Status", "Gateway", "Reference"]}>{payments.map((p) => <tr key={p.id}><td className="whitespace-nowrap">{dateTime(p.created_at)}</td><td>{money(p.amount_minor, p.currency)}</td><td><StatusBadge status={p.status} />{p.failure_reason && <span className="block text-xs text-muted">{p.failure_reason}</span>}</td><td>{p.provider}</td><td className="text-xs break-all text-muted">{p.provider_payment_id}</td></tr>)}</Table> : <Empty title="No payments yet" />}</Panel>
    <Panel title="Invoices">{invoices?.length ? <Table head={["Number", "Company", "Date", "GST", "Total"]}>{invoices.map((i) => <tr key={i.id}><td className="font-medium">{i.number}</td><td>{i.tenants?.name}</td><td>{date(i.issued_at)}</td><td>{money(i.tax_minor, i.currency)}</td><td>{money(i.total_minor, i.currency)}</td></tr>)}</Table> : <Empty title="No invoices yet" />}</Panel></div></>);
}
