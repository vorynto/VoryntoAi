import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/print-button";
import { Badge, Button, buttonClass, ButtonLink, cx, Empty, Notice, PageHeader, Panel, ReleaseBadge, Table, TextField, type Tone } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { date, dateTime, money, number } from "@/lib/format";
import { label, SOURCES } from "@/lib/leads";
import { buckets, change, costPerLead, period, presets, salesPerRupee, type Line, type Report } from "@/lib/report";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import Locked from "../[key]/page";
import { LeadChart, span } from "./chart";
import { brandsOf } from "./data";
export const metadata = { title: "Analytics" };
const none = "–"; const rupees = (n: number) => money(Math.round(n / 100) * 100); // the file has the paise
export default async function Analytics({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string; brand?: string }> }) {
  const { slug } = await params; const s = await searchParams; const w = await getWorkspace(slug); const f = w.feature("module.analytics");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "analytics" })} />;
  if (!w.can("analytics.view")) return <><PageHeader title="Analytics" /><Panel><Empty title="Your role doesn’t include reports">Ask an administrator if you need them.</Empty></Panel></>;
  const today = indiaDay(new Date()); const p = period(s.from, s.to, today); const brands = await brandsOf(w); const brand = brands.find((b) => UUID.test(s.brand ?? "") && b.id === s.brand);
  const { data, error } = await w.db.rpc("marketing_report", { p_tenant: w.tenant.id, p_from: p.from, p_to: p.to, p_brand: (brand?.id ?? null) as string }); if (error) throw new Error(error.message);
  const r = data as unknown as Report; const t = r.now, b = r.before; const base = `/app/${slug}/modules/analytics`; const has = (k: string) => Boolean(w.feature(`module.${k}`)?.has_access); const crm = has("crm"), spend = w.can("analytics.spend");
  const query = (o: { from?: string; to?: string; brand?: string }) => { const q = { from: p.from, to: p.to, brand: brand?.id ?? "", ...o }; return new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString(); };
  const tab = (on: boolean) => cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken");
  const cost = costPerLead(t.spend, t.leads), costBefore = costPerLead(b.spend, b.leads); const series = buckets(r.days);
  type Tile = [string, ReactNode, string, string?, boolean?]; const off = (name: string): Tile => [name, none, "Not in your plan"];
  const tiles: Tile[] = [
    crm ? ["New leads", number(t.leads), change(t.leads, b.leads)] : off("New leads"), crm ? ["Sales won", number(t.won), change(t.won, b.won)] : off("Sales won"),
    crm ? ["Value of sales", rupees(t.won_value), change(t.won_value, b.won_value), t.won_without_value ? `${number(t.won_without_value)} won without a value, so this is too low` : undefined, true] : off("Value of sales"),
    ["Advertising spend", t.spend_entries ? rupees(t.spend) : none, t.spend_entries ? change(t.spend, b.spend) : "Not entered", t.spend_estimated ? "Estimated: some entries were split by day" : undefined, true],
    ["Cost per lead", cost === null ? none : rupees(cost), cost === null ? (t.spend ? "No leads in this period" : "Needs your spend") : costBefore === null ? "None before" : change(cost, costBefore), cost === null ? undefined : "All spend, divided by all new leads"],
    has("landing_pages") ? ["Landing page views", number(t.views), change(t.views, b.views)] : off("Landing page views"), has("social") ? ["Posts marked as posted", number(t.posts), change(t.posts, b.posts)] : off("Posts marked as posted"), has("poster_design") ? ["Posters made", number(t.posters), change(t.posters, b.posters)] : off("Posters made")];
  const lines = (head: string, l: Line[], name: (k: string) => string) => <Table head={[head, "New leads", "Won", "Sales value", "Spend", "Cost per lead", "Sales per ₹1"]}>{l.map((c) => { const each = costPerLead(c.spend, c.leads), back = salesPerRupee(c.won_value, c.spend); return <tr key={c.key}><td className="font-medium break-words">{name(c.key)}</td><td>{number(c.leads)}</td><td>{number(c.won)}</td><td>{c.won_value ? rupees(c.won_value) : none}</td><td>{c.spend ? <>{rupees(c.spend)}{c.estimated && <span className="block text-xs text-muted">Estimated</span>}</> : none}</td><td>{each === null ? none : rupees(each)}</td><td>{back ? `₹${back}` : none}</td></tr>; })}</Table>;
  const source = (name: string, on: boolean, how: string, tone: Tone, when: string | null, note: string) => <tr key={name}><td className="font-medium">{name}</td><td>{on ? <Badge tone={tone}>{how}</Badge> : <Badge>Not in your plan</Badge>}</td><td className="whitespace-nowrap">{on ? (when ?? "Nothing yet") : none}</td><td className="min-w-56 text-muted">{note}</td></tr>;
  const quiet = !t.leads && !t.won && !t.spend_entries && !t.views && !t.posts && !t.posters;
  return (
    <><PageHeader title="Analytics" description={<><span className="hidden print:block">{w.tenant.name}{brand ? `, ${brand.name}` : ""}</span>{date(p.from)} to {date(p.to)}, compared with {date(r.previous_from)} to {date(r.previous_to)}.</>} action={<div className="flex flex-wrap items-center gap-3 print:hidden"><ReleaseBadge status={f.release_status} />{spend && <ButtonLink variant="secondary" href={`${base}/spend`}>Advertising spend</ButtonLink>}{w.can("analytics.export") && <ButtonLink variant="secondary" href={`${base}/emails`}>Reports by email</ButtonLink>}{w.can("analytics.export") && <a className={buttonClass({ variant: "secondary" })} href={`/api/analytics/export?workspace=${slug}&${query({})}`}>Download CSV</a>}<PrintButton /></div>} />
      <div className="mb-6 space-y-3 print:hidden">
        <nav aria-label="Period" className="flex flex-wrap gap-1.5">{presets(today).map((x) => { const on = x.from === p.from && x.to === p.to; return <Link key={x.label} href={`${base}?${query({ from: x.from, to: x.to })}`} aria-current={on ? "page" : undefined} className={tab(on)}>{x.label}</Link>; })}</nav>
        <form key={`${p.from}${p.to}`} className="flex flex-wrap items-end gap-3">{brand && <input type="hidden" name="brand" value={brand.id} />}<TextField label="From" name="from" type="date" required min="2020-01-01" max={today} defaultValue={p.from} /><TextField label="To" name="to" type="date" required min="2020-01-01" max={today} defaultValue={p.to} /><Button type="submit" variant="secondary">Show</Button></form>
        {brands.length > 1 && <nav aria-label="Brand" className="flex flex-wrap gap-1.5">{[{ id: "", name: "All brands" }, ...brands].map((x) => <Link key={x.id} href={`${base}?${query({ brand: x.id })}`} aria-current={(brand?.id ?? "") === x.id ? "page" : undefined} className={tab((brand?.id ?? "") === x.id)}>{x.name}</Link>)}</nav>}
        {p.wrong && <Notice tone="warn">Those dates can’t be used, so this shows the last 30 days. Choose up to a year, ending today or earlier.</Notice>}
      </div>
      <div className="grid gap-5">
        {quiet && <Notice title="Nothing happened in this period">Choose a longer one. Figures appear as you add leads, publish pages and mark posts as posted.</Notice>}
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 print:grid-cols-4">{tiles.map(([k, v, h, note, warn]) => <div key={k} className="rounded-xl border bg-surface p-4 sm:p-5"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-lg font-bold break-words tabular-nums sm:text-2xl print:text-base">{v}</dd><dd className="mt-1 text-sm text-muted">{h}</dd>{note && <dd className={cx("mt-1 text-sm", warn ? "text-warn" : "text-muted")}>{note}</dd>}</div>)}</dl>
        {crm && t.leads > 0 && <Panel title="New leads over time" className="break-inside-avoid"><LeadChart data={series} /><details className="mt-4 text-sm print:hidden"><summary className="font-semibold text-link">See the numbers</summary><div className="mt-3"><Table head={["When", "New leads"]}>{series.map((x) => <tr key={x.from}><td>{span(x)}</td><td>{number(x.leads)}</td></tr>)}</Table></div></details></Panel>}
        {r.channels.length > 0 && <Panel title="By channel" description="A lead counts on the day it arrived. A sale counts on the day it was won.">{lines("Channel", r.channels, (k) => label(SOURCES, k))}</Panel>}
        {r.campaigns.length > 0 && <Panel title="By campaign" description="Leads and spend are matched by campaign name.">{lines("Campaign", r.campaigns, (k) => k)}</Panel>}
        {r.pages.length > 0 && <Panel title="Landing pages"><Table head={["Page", "Views", "Button presses", "Enquiries", "Enquiries per 100 views"]}>{r.pages.map((x) => <tr key={x.id}><td className="font-medium break-words">{x.name}</td><td>{number(x.views)}</td><td>{number(x.clicks)}</td><td>{number(x.enquiries)}</td><td>{x.views ? (x.enquiries / x.views * 100).toFixed(1) : none}</td></tr>)}</Table></Panel>}
        {r.posts.length > 0 && <Panel title="Posts by channel"><Table head={["Channel", "Posted"]}>{r.posts.map((x) => <tr key={x.name}><td className="font-medium">{x.name}</td><td>{number(x.n)}</td></tr>)}</Table></Panel>}
        {crm && !!r.people?.length && <Panel title="By person"><Table head={["Person", "New leads", "Not contacted", "Won", "Sales value"]}>{r.people.map((x, i) => <tr key={i}><td className="font-medium break-words">{x.name ?? "No owner"}</td><td>{number(x.leads)}</td><td>{number(x.waiting)}</td><td>{number(x.won)}</td><td>{x.won_value ? rupees(x.won_value) : none}</td></tr>)}</Table></Panel>}
        <Panel title="Where these numbers come from" description={`Counted ${dateTime(r.made_at)}.`}><Table head={["Source", "How it’s known", "Latest", ""]}>{[
          source("Leads and sales", crm, "Measured", "good", r.latest.leads && dateTime(r.latest.leads), "Sale values are what your team typed on each lead."),
          source("Landing pages", has("landing_pages"), "Measured", "good", r.latest.pages && date(r.latest.pages), "Ad blockers hide some views, so the real number is a little higher."),
          source("Posts", has("social"), "Recorded by your team", "neutral", r.latest.posts && dateTime(r.latest.posts), "Counted when someone marks a post as posted. Likes and reach aren’t available yet."),
          source("Advertising spend", true, "Entered by hand", "neutral", r.latest.spend && dateTime(r.latest.spend), "An entry that is only partly in the period is split evenly by day and marked as estimated."),
          <tr key="x"><td className="font-medium">Meta Ads, Google Ads and website visits</td><td><Badge>Not connected</Badge></td><td>{none}</td><td className="min-w-56 text-muted">We can’t read these accounts yet, so nothing from them is shown.</td></tr>]}</Table></Panel>
      </div></>
  );
}
