import Link from "next/link";
import { Month } from "@/components/month";
import { ButtonLink, Badge, cx, Empty, Meter, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { clock, dayName, fromIndia, indiaDay, monthDays, monthName } from "@/lib/calendar";
import { dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { postState } from "@/lib/social";
import { UUID } from "@/lib/studio";
import Locked from "../[key]/page";
export const metadata = { title: "Social media" };
const PAGE = 30; const COLUMNS = "id, title, status, scheduled_at, channels, updated_at, brands(name)" as const;
const filters = [["", "All"], ["draft", "Drafts"], ["in_review", "In review"], ["approved", "Approved"], ["posted", "Posted"], ["archived", "Archived"]] as const;
type Search = { month?: string; view?: string; brand?: string; status?: string; page?: string };
export default async function Social({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params; const q = await searchParams; const w = await getWorkspace(slug); const f = w.feature("module.social");
  if (!f?.has_access) return <Locked params={Promise.resolve({ slug, key: "social" })} />;
  const base = `/app/${slug}/modules/social`; const today = indiaDay(new Date()); const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(q.month ?? "") ? q.month! : today.slice(0, 7); const list = q.view === "list";
  const brand = UUID.test(q.brand ?? "") ? q.brand! : ""; const status = filters.find((x) => x[0] === q.status)?.[0] ?? ""; const page = Math.min(500, Math.max(1, Number(q.page) || 1)); const edit = w.can("social.edit"); const quota = w.feature("scheduled_posts");
  const link = (o: Search) => { const p = new URLSearchParams(Object.entries({ ...(list ? { view: "list" } : {}), ...(brand ? { brand } : {}), ...o }).filter((e): e is [string, string] => Boolean(e[1]))); return p.size ? `${base}?${p}` : base; };
  const days = monthDays(month); const from = () => { const x = w.db.from("social_posts").select(COLUMNS).eq("tenant_id", w.tenant.id); return brand ? x.eq("brand_id", brand) : x; };
  const nothing = Promise.resolve({ data: [], error: null });
  let rows = from().order("updated_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE); rows = status === "draft" ? rows.in("status", ["draft", "changes_requested"]) : status ? rows.eq("status", status) : rows.neq("status", "archived");
  const [brands, due, planned, undated, all, plans] = await Promise.all([
    w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"),
    from().eq("status", "approved").lte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(20),
    list ? nothing : from().gte("scheduled_at", fromIndia(`${days[0]}T00:00`)!).lte("scheduled_at", new Date(Date.parse(fromIndia(`${days.at(-1)}T23:59`)!) + 59_999).toISOString()).not("status", "in", "(archived,cancelled)").order("scheduled_at").limit(1000),
    list ? nothing : from().is("scheduled_at", null).in("status", ["generating", "draft", "in_review", "changes_requested", "approved", "failed"]).order("updated_at", { ascending: false }).limit(12),
    list ? rows : nothing,
    edit ? w.db.from("post_plans").select("id, from_day, to_day, status, brands(name)").eq("tenant_id", w.tenant.id).in("status", ["planning", "ready"]).order("created_at", { ascending: false }).limit(5) : nothing,
  ]);
  const failed = [brands, due, planned, undated, all, plans].find((r) => r.error); if (failed) throw new Error(failed.error!.message);
  type Row = NonNullable<typeof due.data>[number]; const by = new Map<string, Row[]>(); for (const p of planned.data!) { const d = indiaDay(p.scheduled_at!); by.set(d, [...(by.get(d) ?? []), p]); }
  const row = (p: Row) => { const s = postState(p); return <li key={p.id}><Link href={`${base}/${p.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{p.title}</span><span className="block text-sm text-muted">{p.brands?.name}, {p.channels.length === 1 ? "1 channel" : `${p.channels.length} channels`}{p.scheduled_at && `, ${dateTime(p.scheduled_at)}`}</span></span><Badge tone={s.tone}>{s.label}</Badge></Link></li>; };
  const tab = (on: boolean) => cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken");
  return (
    <div data-wide>
      <PageHeader title="Social media" description="Write, plan and approve posts for every channel. Post them yourself when they’re due, or let them go out on their own." action={<div className="flex flex-wrap items-center gap-3"><ReleaseBadge status={f.release_status} /><ButtonLink variant="secondary" href={`${base}/accounts`}>Automatic posting</ButtonLink><ButtonLink variant="secondary" href={`${base}/autopilot`}>Autopilot</ButtonLink>{edit && <><ButtonLink variant="secondary" href={`${base}/plan`}>Plan a month</ButtonLink><ButtonLink href={`${base}/new`}>New post</ButtonLink></>}</div>} />
      {due.data!.length > 0 && <div className="mb-6"><Panel title="Ready to post" description="These are approved and their time has come."><ul className="divide-y">{due.data!.map(row)}</ul></Panel></div>}
      {plans.data!.length > 0 && <div className="mb-6"><Panel title="Plans to finish"><ul className="-my-3 divide-y">{plans.data!.map((p) => <li key={p.id}><Link href={`${base}/plan/${p.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="font-medium">{p.brands?.name}, {dayName(p.from_day)} to {dayName(p.to_day)}</span><Badge tone={p.status === "ready" ? "warn" : "neutral"}>{p.status === "ready" ? "Waiting for you" : "Planning"}</Badge></Link></li>)}</ul></Panel></div>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="View" className="flex gap-1.5"><Link href={link({ view: "" })} aria-current={!list ? "page" : undefined} className={tab(!list)}>Calendar</Link><Link href={link({ view: "list" })} aria-current={list ? "page" : undefined} className={tab(list)}>List</Link></nav>
        {quota && <div className="w-60 text-sm"><p className="mb-1.5 flex justify-between"><span>Posts this month</span><span className="tabular-nums">{number(quota.consumed)}{quota.is_unlimited ? "" : ` of ${number(quota.limit_value ?? 0)}`}</span></p>{!quota.is_unlimited && <Meter used={quota.consumed} limit={quota.limit_value ?? 0} label="Posts used this month" />}</div>}
      </div>
      {brands.data!.length > 1 && <nav aria-label="Filter by brand" className="mb-5 flex flex-wrap gap-1.5">{[{ id: "", name: "All brands" }, ...brands.data!].map((b) => <Link key={b.id} href={link({ brand: b.id, month: list ? "" : month, status })} aria-current={brand === b.id ? "page" : undefined} className={tab(brand === b.id)}>{b.name}</Link>)}</nav>}
      {list ? <>
        <nav aria-label="Filter by status" className="mb-3 flex flex-wrap gap-1.5">{filters.map(([k, label]) => <Link key={k} href={link({ status: k })} aria-current={status === k ? "page" : undefined} className={tab(status === k)}>{label}</Link>)}</nav>
        <Panel>{all.data!.length ? <ul className="-my-3 divide-y">{all.data!.slice(0, PAGE).map(row)}</ul> : <Empty title="Nothing here">No posts match this filter.</Empty>}</Panel>
        {(page > 1 || all.data!.length > PAGE) && <div className="mt-6 flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link({ status, page: String(page - 1) })}>Newer</ButtonLink> : <span />}{all.data!.length > PAGE && <ButtonLink variant="secondary" size="sm" href={link({ status, page: String(page + 1) })}>Older</ButtonLink>}</div>}
      </> : <div className="grid items-start gap-6 xl:grid-cols-[1fr_18rem]">
        <Month month={month} today={today} label={`Posts in ${monthName(month)}`} empty="Nothing planned this month." link={(m) => link({ month: m })} add={edit ? { href: (d) => `${base}/new?date=${d}`, label: "New post" } : undefined}
          days={new Map([...by].map(([d, list]) => [d, list.map((p) => { const s = postState(p); return { key: p.id, href: `${base}/${p.id}`, lead: clock(p.scheduled_at!), text: p.title, tone: s.tone, note: s.label }; })]))} />
        <Panel title="No date yet">{undated.data!.length ? <ul className="-my-3 divide-y">{undated.data!.map(row)}</ul> : <p className="text-sm text-muted">{edit ? "Posts you haven’t dated appear here." : "Nothing is waiting for a date."}</p>}</Panel>
      </div>}
    </div>
  );
}
