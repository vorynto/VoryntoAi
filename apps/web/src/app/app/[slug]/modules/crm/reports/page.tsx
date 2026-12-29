import Link from "next/link";
import { cx, Empty, PageHeader, Panel, Table } from "@/components/ui";
import { money, number } from "@/lib/format";
import { label, SOURCES } from "@/lib/leads";
import { UUID } from "@/lib/studio";
import { crm, getBrands, getPeople, getStages } from "../data";
export const metadata = { title: "Lead reports" };
type Line = { key: string | null; total: number; won: number; lost: number; waiting?: number };
type Report = { total: number; won: number; lost: number; waiting: number; won_value: number; open_value: number; stages: Record<string, number>; sources: Line[]; campaigns: Line[]; people: Line[] };
const rate = (won: number, total: number) => (total ? `${Math.round((won / total) * 100)}%` : "—");
export default async function Reports({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ days?: string; brand?: string }> }) {
  const { slug } = await params; const s = await searchParams; const w = await crm(slug); const days = [7, 30, 90, 365].find((d) => String(d) === s.days) ?? 30; const brand = UUID.test(s.brand ?? "") ? s.brand! : "";
  const [stages, people, brands, r] = await Promise.all([getStages(w), getPeople(w), getBrands(w), w.db.rpc("lead_report", { p_tenant: w.tenant.id, p_from: new Date(new Date().getTime() - days * 86_400_000).toISOString(), p_brand: (brand || null) as string })]);
  if (r.error) throw new Error(r.error.message); const d = r.data as unknown as Report; const base = `/app/${slug}/modules/crm/reports`; const max = Math.max(1, ...Object.values(d.stages));
  const tab = (on: boolean) => cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken"); const link = (o: { days?: number; brand?: string }) => `${base}?${new URLSearchParams({ days: String(o.days ?? days), ...((o.brand ?? brand) ? { brand: o.brand ?? brand } : {}) })}`;
  const table = (head: string, lines: Line[], name: (k: string | null) => string, waiting = false) => <Table head={[head, "Leads", "Won", "Lost", "Won rate", ...(waiting ? ["Not contacted"] : [])]}>{lines.map((l) => <tr key={l.key ?? ""}><td className="font-medium break-words">{name(l.key)}</td><td>{number(l.total)}</td><td>{number(l.won)}</td><td>{number(l.lost)}</td><td>{rate(l.won, l.total)}</td>{waiting && <td>{number(l.waiting ?? 0)}</td>}</tr>)}</Table>;
  return (
    <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="Lead reports" description={`Leads that arrived in the period, and where they are now.${w.can("leads.view_all") ? "" : " Only your own leads are counted."}`} /></div>
      <nav aria-label="Period" className="mb-3 flex flex-wrap gap-1.5">{[7, 30, 90, 365].map((n) => <Link key={n} href={link({ days: n })} aria-current={n === days ? "page" : undefined} className={tab(n === days)}>{n === 365 ? "Last year" : `Last ${n} days`}</Link>)}</nav>
      {brands.length > 1 && <nav aria-label="Brand" className="mb-5 flex flex-wrap gap-1.5">{[{ id: "", name: "All brands" }, ...brands].map((b) => <Link key={b.id} href={b.id ? link({ brand: b.id }) : `${base}?days=${days}`} aria-current={brand === b.id ? "page" : undefined} className={tab(brand === b.id)}>{b.name}</Link>)}</nav>}
      {!d.total ? <Panel><Empty title="No leads in this period">Choose a longer one, or add some leads.</Empty></Panel> : <div className="grid gap-5">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{([["New leads", number(d.total), `${number(d.waiting)} not contacted yet`], ["Won", number(d.won), `${rate(d.won, d.total)} of all leads`], ["Value won", money(d.won_value), "Where a value was entered"], ["Value still open", money(d.open_value), "Where a value was entered"]] as const).map(([k, v, h]) => <div key={k} className="rounded-xl border bg-surface p-5"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-2xl font-bold break-words tabular-nums">{v}</dd><dd className="mt-1 text-sm text-muted">{h}</dd></div>)}</dl>
        <Panel title="Where they are now"><ul className="space-y-3 text-sm">{stages.map((x) => { const n = d.stages[x.id] ?? 0; return <li key={x.id}><p className="mb-1 flex justify-between gap-3"><span className="min-w-0 break-words">{x.name}</span><span className="tabular-nums">{number(n)}</span></p><div aria-hidden="true" className="h-2 rounded-full bg-sunken"><div className={cx("h-full rounded-full", x.kind === "lost" ? "bg-danger" : "bg-brand")} style={{ width: `${(n / max) * 100}%` }} /></div></li>; })}</ul></Panel>
        <Panel title="By source">{table("Source", d.sources, (k) => label(SOURCES, k ?? ""))}</Panel>
        {d.campaigns.length > 0 && <Panel title="By campaign">{table("Campaign", d.campaigns, (k) => k ?? "")}</Panel>}
        {w.can("leads.view_all") && <Panel title="By person">{table("Person", d.people, (k) => (k ? people.name(k) : "No owner"), true)}</Panel>}
      </div>}</>
  );
}
