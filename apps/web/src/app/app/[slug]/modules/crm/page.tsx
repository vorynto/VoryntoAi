import Link from "next/link";
import { ButtonLink, buttonClass, Badge, cx, Empty, Meter, PageHeader, Panel, ReleaseBadge, SelectField, TextField, type Tone } from "@/components/ui";
import { dateTime, money, number } from "@/lib/format";
import { HEAT, heat, label, SOURCES, type Heat } from "@/lib/leads";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import Locked from "../[key]/page";
import { getBrands, getPeople, getStages, scoresOf, type Stage } from "./data";
export const metadata = { title: "Leads" };
const PAGE = 50, CARDS = 25; const COLUMNS = "id, name, phone, email, interest, value_minor, source, stage_id, assigned_to, follow_up_at, follow_up_note, last_contact_at, created_at" as const;
const tone: Record<string, Tone> = { open: "neutral", won: "good", lost: "danger" };
type Search = { view?: string; brand?: string; stage?: string; person?: string; source?: string; score?: string; q?: string; page?: string };
const past = (t: string) => Date.parse(t) <= Date.now();
const days = (t: string) => Math.floor((Date.now() - Date.parse(t)) / 86_400_000);
export default async function Leads({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params; const s = await searchParams; const w = await getWorkspace(slug); const f = w.feature("module.crm");
  if (!f?.has_access) return <Locked params={Promise.resolve({ slug, key: "crm" })} />;
  const title = <PageHeader title="Leads" description={w.can("leads.view_all") ? "Every enquiry, who has it, and what happens next." : "The leads you’re handling, and what happens next."} action={<div className="flex flex-wrap items-center gap-3"><ReleaseBadge status={f.release_status} />{w.can("leads.edit") && <ButtonLink href={`/app/${slug}/modules/crm/new`}>New lead</ButtonLink>}</div>} />;
  if (!w.can("leads.view")) return <>{title}<Panel><Empty title="Your role doesn’t include leads">Ask an administrator if you need them.</Empty></Panel></>;
  const base = `/app/${slug}/modules/crm`; const [stages, brands, people] = await Promise.all([getStages(w), getBrands(w), getPeople(w)]); const all = w.can("leads.view_all"), manage = w.can("leads.manage"); const quota = w.feature("leads");
  // Only characters a name, number or address can have, so a search can't change the query.
  const q = String(s.q ?? "").replace(/[^\p{L}\p{M}\p{N}@.+ _-]/gu, " ").trim().slice(0, 80); const digits = q.replace(/\D/g, "").replace(/^0+/, ""); const pick = <T extends string>(v: T | undefined, ok: boolean) => (v && ok ? v : "");
  const brand = pick(s.brand, UUID.test(s.brand ?? "")), stage = pick(s.stage, stages.some((x) => x.id === s.stage)), person = pick(s.person, s.person === "none" || UUID.test(s.person ?? "")), source = pick(s.source, Object.hasOwn(SOURCES, s.source ?? ""));
  const score = pick(s.score, s.score === "best" || Object.hasOwn(HEAT, s.score ?? "")); const list = s.view === "list" || Boolean(stage || score); const page = Math.min(500, Math.max(1, Number(s.page) || 1));
  const from = (count = false) => {
    let x = w.db.from("leads").select(COLUMNS, count ? { count: "exact" } : undefined).eq("tenant_id", w.tenant.id);
    if (brand) x = x.eq("brand_id", brand); if (source) x = x.eq("source", source); if (person) x = person === "none" ? x.is("assigned_to", null) : x.eq("assigned_to", person);
    if (q) x = x.or(search);
    return x;
  };
  const search = [`name.ilike."%${q}%"`, `email.ilike."%${q.toLowerCase()}%"`, ...(digits.length >= 4 && /^[\d+ .-]+$/.test(q) ? [`phone_key.like."%${digits}%"`] : [])].join(",");
  // Best first. Leads without a score are closed, or asked not to be contacted.
  const scored = () => { const band = HEAT[score as Heat] ?? { from: 0, to: 100 }; let x = w.db.from("leads").select(`${COLUMNS}, lead_scores!inner(score)`).eq("tenant_id", w.tenant.id).gte("lead_scores.score", band.from).lte("lead_scores.score", band.to);
    if (brand) x = x.eq("brand_id", brand); if (source) x = x.eq("source", source); if (stage) x = x.eq("stage_id", stage); if (person) x = person === "none" ? x.is("assigned_to", null) : x.eq("assigned_to", person); if (q) x = x.or(search); return x.order("lead_scores(score)", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE); };
  const [due, rows, columns] = await Promise.all([
    from().lte("follow_up_at", new Date().toISOString()).order("follow_up_at").limit(10),
    list ? score ? scored() : (stage ? from().eq("stage_id", stage) : from()).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE) : null,
    list ? null : Promise.all(stages.map((x) => from(true).eq("stage_id", x.id).order("stage_changed_at", { ascending: false }).limit(CARDS)))]);
  const bad = [due, rows, ...(columns ?? [])].find((r) => r?.error); if (bad) throw new Error(bad.error!.message);
  type Row = NonNullable<typeof due.data>[number]; const at = (id: string): Stage => stages.find((x) => x.id === id)!; const filtered = Boolean(brand || person || source || q || stage || score);
  const shown = [...due.data!, ...(rows?.data ?? []), ...(columns ?? []).flatMap((c) => c.data!)].map((l) => l.id); const marks = await scoresOf(w, [...new Set(shown)]); const mark = (id: string) => { const n = marks?.get(id); return n === undefined ? null : <Badge tone={heat(n) === "hot" ? "good" : "neutral"}>{HEAT[heat(n)].name} {n}</Badge>; };
  const link = (o: Search) => { const p = new URLSearchParams(Object.entries({ brand, person, source, q, score: o.view === "list" ? score : "", ...o }).filter((e): e is [string, string] => Boolean(e[1]))); return p.size ? `${base}?${p}` : base; };
  const next = (l: Row) => (l.follow_up_at ? <span className={past(l.follow_up_at) ? "font-semibold text-warn" : ""}>Follow up {dateTime(l.follow_up_at)}</span> : at(l.stage_id).kind !== "open" ? null : !l.last_contact_at ? <span className={days(l.created_at) >= 1 ? "font-semibold text-warn" : ""}>Not contacted yet{days(l.created_at) >= 1 && `, ${days(l.created_at)} ${days(l.created_at) === 1 ? "day" : "days"}`}</span> : "No next step");
  const card = (l: Row) => <li key={l.id}><Link href={`${base}/${l.id}`} className="block rounded-lg border bg-surface p-3 text-sm hover:border-muted"><span className="block font-semibold break-words">{l.name}</span>{l.interest && <span className="block break-words">{l.interest}</span>}<span className="mt-1 block text-xs text-muted">{next(l)}</span><span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted"><span>{l.assigned_to ? people.name(l.assigned_to) : "No owner"}</span>{l.value_minor !== null && <span className="tabular-nums">{money(l.value_minor)}</span>}</span>{marks?.has(l.id) && <span className="mt-1.5 block">{mark(l.id)}</span>}</Link></li>;
  const row = (l: Row) => <li key={l.id}><Link href={`${base}/${l.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{l.name}{l.interest && <span className="font-normal text-muted"> {l.interest}</span>}</span><span className="block text-sm break-words text-muted">{l.phone || l.email}, {label(SOURCES, l.source)}, {l.assigned_to ? people.name(l.assigned_to) : "no owner"}</span></span><span className="flex flex-wrap items-center gap-3 text-sm text-muted">{next(l)}{mark(l.id)}<Badge tone={tone[at(l.stage_id).kind]}>{at(l.stage_id).name}</Badge></span></Link></li>;
  const tab = (on: boolean) => cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken"); const none = !filtered && (list ? !rows!.data!.length && page === 1 : columns!.every((c) => !c.count));
  return (
    <div data-wide>{title}
      {due.data!.length > 0 && <div className="mb-6"><Panel title="Follow up now"><ul className="-my-3 divide-y">{due.data!.map((l) => <li key={l.id}><Link href={`${base}/${l.id}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm hover:text-link"><span className="min-w-0 break-words"><span className="font-medium">{l.name}</span>{l.follow_up_note && <span className="text-muted">: {l.follow_up_note}</span>}</span><span className="text-muted">{dateTime(l.follow_up_at)}{all && `, ${people.name(l.assigned_to)}`}</span></Link></li>)}</ul></Panel></div>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Lead pages" className="flex flex-wrap gap-1.5"><Link href={link({})} aria-current={!list ? "page" : undefined} className={tab(!list)}>Pipeline</Link><Link href={link({ view: "list" })} aria-current={list ? "page" : undefined} className={tab(list)}>List</Link><Link href={`${base}/appointments`} className={tab(false)}>Appointments</Link><Link href={`${base}/reports`} className={tab(false)}>Reports</Link>{manage && <><Link href={`${base}/forms`} className={tab(false)}>Enquiry forms</Link><Link href={`${base}/connections`} className={tab(false)}>Connections</Link><Link href={`${base}/import`} className={tab(false)}>Import</Link><Link href={`${base}/settings`} className={tab(false)}>Setup</Link></>}</nav>
        {quota && <div className="w-60 text-sm"><p className="mb-1.5 flex justify-between"><span>New leads this month</span><span className="tabular-nums">{number(quota.consumed)}{quota.is_unlimited ? "" : ` of ${number(quota.limit_value ?? 0)}`}</span></p>{!quota.is_unlimited && <Meter used={quota.consumed} limit={quota.limit_value ?? 0} label="New leads this month" />}</div>}
      </div>
      <form role="search" className="mb-6 grid grid-cols-2 items-end gap-3 rounded-xl border bg-surface p-4 lg:flex">
        {list && <input type="hidden" name="view" value="list" />}<div className="col-span-2 lg:flex-1"><TextField label="Search" name="q" type="search" defaultValue={q} placeholder="Name, phone or email" /></div>
        {brands.length > 1 && <SelectField label="Brand" name="brand" defaultValue={brand} placeholder="All brands" options={brands.map((b) => ({ value: b.id, label: b.name }))} />}
        {list && <SelectField label="Stage" name="stage" defaultValue={stage} placeholder="All stages" options={stages.map((x) => ({ value: x.id, label: x.name }))} />}
        {all && <SelectField label="Owner" name="person" defaultValue={person} placeholder="Everyone" options={[{ value: "none", label: "No owner" }, ...people.options]} />}
        <SelectField label="Came from" name="source" defaultValue={source} placeholder="Anywhere" options={Object.entries(SOURCES).map(([value, l]) => ({ value, label: l }))} />
        {marks && <SelectField label="Score" name="score" defaultValue={score} placeholder="Any" options={[{ value: "best", label: "Highest first" }, ...Object.entries(HEAT).map(([value, h]) => ({ value, label: h.name }))]} />}
        <div className="flex gap-2"><button type="submit" className={buttonClass({ variant: "secondary" })}>Show</button>{filtered && <ButtonLink variant="ghost" href={list ? `${base}?view=list` : base}>Clear</ButtonLink>}</div>
      </form>
      {none ? <Panel><Empty title="No leads yet">{manage ? "Add one by hand, bring in a list, or share an enquiry form and let them arrive." : "Leads you add or are given appear here."}{manage && <div className="mt-4 flex flex-wrap justify-center gap-2"><ButtonLink size="sm" href={`${base}/forms`}>Make an enquiry form</ButtonLink><ButtonLink size="sm" variant="secondary" href={`${base}/import`}>Import a list</ButtonLink></div>}</Empty></Panel>
        : list ? <><Panel>{rows!.data!.length ? <ul className="-my-3 divide-y">{rows!.data!.slice(0, PAGE).map(row)}</ul> : <Empty title="Nothing here">No leads match this search.</Empty>}</Panel>
          {(page > 1 || rows!.data!.length > PAGE) && <div className="mt-6 flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link({ view: "list", stage, page: String(page - 1) })}>Newer</ButtonLink> : <span />}{rows!.data!.length > PAGE && <ButtonLink variant="secondary" size="sm" href={link({ view: "list", stage, page: String(page + 1) })}>Older</ButtonLink>}</div>}
          {w.can("leads.export") && <p className="mt-6 text-sm"><a href={`/api/leads/export?workspace=${slug}${brand ? `&brand=${brand}` : ""}`} download className="font-semibold text-link">Download {brand ? "this brand’s" : "all"} leads as CSV</a> <span className="text-muted">Other filters don’t apply. Downloads are recorded in the activity log.</span></p>}</>
        : <div className="flex flex-col gap-4 md:flex-row md:overflow-x-auto md:pb-3" tabIndex={0} role="group" aria-label="Pipeline">{stages.map((x, i) => { const c = columns![i]!; const total = c.count ?? 0; return (
          <section key={x.id} aria-label={x.name} className="rounded-xl bg-sunken p-3 md:w-64 md:shrink-0"><h2 className="mb-2 flex justify-between gap-2 px-1 text-sm"><span className="min-w-0 break-words">{x.name}</span><span className="text-muted tabular-nums">{number(total)}</span></h2>
            {total > 0 && <ul className="space-y-2">{c.data!.map(card)}</ul>}{total > CARDS && <Link href={link({ view: "list", stage: x.id })} className="mt-2 block px-1 text-sm font-semibold text-link">See all {number(total)}</Link>}</section>); })}</div>}
    </div>
  );
}
