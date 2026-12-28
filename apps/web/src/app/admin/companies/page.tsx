import Link from "next/link";
import { Button, ButtonLink, Empty, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { date, money } from "@/lib/format";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "Companies" };
export default async function Companies({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const s = await requireStaff("companies.view"); const { q = "", page = "1" } = await searchParams; const n = Math.max(1, Number(page) || 1); const size = 50; const term = q.replace(/[%_\\,()]/g, " ").trim();
  let query = s.db.from("tenants").select("id, name, status, source, created_at, subscriptions(status, amount_minor, billing_interval, plan_versions!subscriptions_plan_version_id_fkey(plans!plan_versions_plan_id_fkey(name)))", { count: "exact" }).order("created_at", { ascending: false }).range((n - 1) * size, n * size - 1);
  if (term) query = query.ilike("name", `%${term}%`);
  const { data, count } = await query;
  return (<><PageHeader title="Companies" description={`${count ?? 0} ${term ? "matching" : "in total"}`} action={s.can("companies.manage") && <ButtonLink href="/admin/companies/new">Create company</ButtonLink>} />
    <Panel><form className="mb-5 flex max-w-md gap-2"><input name="q" defaultValue={q} aria-label="Search by name" placeholder="Search by name" className="field" /><Button type="submit" variant="secondary">Search</Button></form>
      {data?.length ? <Table head={["Company", "Plan", "Subscription", "Price", "Joined"]}>{data.map((t) => { const x = t.subscriptions as unknown as { status: string; amount_minor: number; billing_interval: string; plan_versions: { plans: { name: string } } } | null; const sub = Array.isArray(x) ? x[0] : x; return <tr key={t.id}><td><Link href={`/admin/companies/${t.id}`} className="font-semibold text-link">{t.name}</Link>{t.status !== "active" && <span className="ml-2"><StatusBadge status={t.status} /></span>}</td><td>{sub?.plan_versions?.plans?.name ?? "–"}</td><td>{sub ? <StatusBadge status={sub.status} /> : "–"}</td><td>{sub ? `${money(sub.amount_minor)} ${sub.billing_interval}` : "–"}</td><td className="whitespace-nowrap">{date(t.created_at)}</td></tr>; })}</Table> : <Empty title={term ? "No company matches that name" : "No companies yet"} />}
      {(count ?? 0) > n * size && <ButtonLink className="mt-4" size="sm" variant="secondary" href={`?q=${encodeURIComponent(q)}&page=${n + 1}`}>Next page</ButtonLink>}</Panel></>);
}
