import { Badge, Meter, PageHeader, Panel, Table } from "@/components/ui";
import { date, dateTime, humanize, number, quantity } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
export const metadata = { title: "Usage" };
export default async function Usage({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const metered = w.entitlements.filter((e) => e.limit_type !== "boolean");
  const { data: ledger } = w.can("usage.view") ? await w.db.from("usage_ledger").select("*").eq("tenant_id", w.tenant.id).order("id", { ascending: false }).limit(50) : { data: null };
  const reset = metered.find((e) => e.resets_at)?.resets_at;
  return (
    <>
      <PageHeader title="Usage" description={reset ? `Monthly quotas reset on ${date(reset)}.` : undefined} />
      <div className="grid gap-5"><Panel><Table head={["Allowance", "Used", "In progress", "Left", "Limit", ""]}>{metered.map((e) => <tr key={e.feature_key}><td className="font-medium">{e.name}</td>{e.has_access ? <><td>{quantity(e.consumed, e.unit)}</td><td>{e.limit_type === "concurrent" ? "–" : number(e.reserved)}</td><td>{e.is_unlimited ? "Unlimited" : quantity(e.remaining ?? 0, e.unit)}</td><td>{e.is_unlimited ? "Unlimited" : `${quantity(e.limit_value ?? 0, e.unit)}${e.limit_type === "monthly" ? " a month" : ""}`}</td><td className="w-32">{!e.is_unlimited && <Meter used={e.consumed + e.reserved} limit={e.limit_value ?? 0} label={e.name} />}</td></> : <td colSpan={5}><Badge>{humanize(e.state)}</Badge></td>}</tr>)}</Table></Panel>
        {!!ledger?.length && <Panel title="History" description="Every quota movement, newest first."><Table head={["When", "Allowance", "Event", "Amount"]}>{ledger.map((l) => <tr key={l.id}><td>{dateTime(l.created_at)}</td><td>{w.feature(l.feature_key)?.name}</td><td>{humanize(l.event)}</td><td>{number(l.amount)}</td></tr>)}</Table></Panel>}</div>
    </>
  );
}
