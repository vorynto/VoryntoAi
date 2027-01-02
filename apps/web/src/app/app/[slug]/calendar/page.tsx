import Link from "next/link";
import { Month, type MonthItem } from "@/components/month";
import { ButtonLink, cx, PageHeader } from "@/components/ui";
import { clock, fromIndia, indiaDay, monthDays, monthName } from "@/lib/calendar";
import { visitState } from "@/lib/appointments";
import { getWorkspace } from "@/lib/session";
import { postState } from "@/lib/social";
import { UUID } from "@/lib/studio";
import { ENTRY_KINDS, type EntryKind } from "./kinds";
export const metadata = { title: "Calendar" };
type Search = { month?: string; brand?: string; show?: string };
const MOST = 1000;
/** Everything with a date in one place. Each list is limited by the database to what this person may see. */
export default async function Calendar({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const w = await getWorkspace((await params).slug); const q = await searchParams; const root = `/app/${w.tenant.slug}`, base = `${root}/calendar`; const today = indiaDay(new Date());
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(q.month ?? "") ? q.month! : today.slice(0, 7); const brand = UUID.test(q.brand ?? "") ? q.brand! : ""; const days = monthDays(month), first = days[0]!, last = days.at(-1)!;
  const kinds = [["plans", "Campaigns and events", true], ["posts", "Social posts", w.can("social.view") && Boolean(w.feature("module.social")?.has_access)], ["tasks", "Tasks", true], ["visits", "Appointments", w.can("leads.view") && Boolean(w.feature("module.crm")?.has_access)], ["leads", "Lead follow-ups", w.can("leads.view") && Boolean(w.feature("module.crm")?.has_access)]] as const;
  const show = kinds.find((k) => k[0] === q.show && k[2])?.[0] ?? ""; const wanted = (k: string) => (!show || show === k) && kinds.find((x) => x[0] === k)![2];
  const link = (o: Search) => { const p = new URLSearchParams(Object.entries({ month: month === today.slice(0, 7) ? "" : month, brand, show, ...o }).filter((e): e is [string, string] => Boolean(e[1]))); return p.size ? `${base}?${p}` : base; };
  const from = fromIndia(`${first}T00:00`)!, to = new Date(Date.parse(fromIndia(`${last}T23:59`)!) + 59_999).toISOString(); const none = Promise.resolve({ data: [], error: null });
  const plans = () => { const x = w.db.from("calendar_entries").select("id, title, kind, from_day, to_day").eq("tenant_id", w.tenant.id).lte("from_day", last).gte("to_day", first).order("from_day").limit(MOST); return brand ? x.or(`brand_id.eq.${brand},brand_id.is.null`) : x; };
  const posts = () => { const x = w.db.from("social_posts").select("id, title, status, scheduled_at").eq("tenant_id", w.tenant.id).gte("scheduled_at", from).lte("scheduled_at", to).not("status", "in", "(archived,cancelled)").order("scheduled_at").limit(MOST); return brand ? x.eq("brand_id", brand) : x; };
  const tasks = () => { const x = w.db.from("tasks").select("id, title, status, due_day").eq("tenant_id", w.tenant.id).gte("due_day", first).lte("due_day", last).order("due_day").limit(MOST); return brand ? x.eq("brand_id", brand) : x; };
  const leads = () => { const x = w.db.from("leads").select("id, name, follow_up_at").eq("tenant_id", w.tenant.id).gte("follow_up_at", from).lte("follow_up_at", to).order("follow_up_at").limit(MOST); return brand ? x.eq("brand_id", brand) : x; };
  const visits = () => { const x = w.db.from("appointments").select("id, name, title, status, starts_at").eq("tenant_id", w.tenant.id).neq("status", "cancelled").gte("starts_at", from).lte("starts_at", to).order("starts_at").limit(MOST); return brand ? x.eq("brand_id", brand) : x; };
  const [brands, plansFound, b, c, d, v] = await Promise.all([w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"), wanted("plans") ? plans() : none, wanted("posts") ? posts() : none, wanted("tasks") ? tasks() : none, wanted("leads") ? leads() : none, wanted("visits") ? visits() : none]);
  const ready = plansFound.error?.code !== "PGRST205", a = ready ? plansFound : await none; // the table arrives with the database update
  const failed = [brands, a, b, c, d, v].find((r) => r.error); if (failed) throw new Error(failed.error!.message);
  const by = new Map<string, MonthItem[]>(); const put = (day: string, i: MonthItem) => { const l = by.get(day); if (l) l.push(i); else by.set(day, [i]); }; const now = new Date().toISOString();
  for (const e of a.data!) for (const day of days) if (day >= e.from_day && day <= e.to_day) put(day, { key: e.id, href: `${base}/${e.id}`, lead: ENTRY_KINDS[e.kind as EntryKind], text: e.title, tone: e.kind === "deadline" ? "warn" : "good" });
  for (const p of b.data!) { const s = postState(p); put(indiaDay(p.scheduled_at!), { key: p.id, href: `${root}/modules/social/${p.id}`, lead: `Post, ${clock(p.scheduled_at!)}`, text: p.title, tone: s.tone, note: s.label }); }
  for (const t of c.data!) put(t.due_day!, { key: t.id, href: `${root}/tasks/${t.id}`, lead: t.status === "done" ? "Task done" : "Task", text: t.title, tone: t.status !== "done" && t.due_day! < today ? "danger" : "neutral", note: t.status !== "done" && t.due_day! < today ? "late" : undefined });
  for (const x of v.data!) { const s = visitState(x); put(indiaDay(x.starts_at), { key: x.id, href: `${root}/modules/crm/appointments/${x.id}`, lead: `${x.title}, ${clock(x.starts_at)}`, text: x.name, tone: s.tone, note: s.label }); }
  for (const l of d.data!) put(indiaDay(l.follow_up_at!), { key: l.id, href: `${root}/modules/crm/${l.id}`, lead: `Follow up, ${clock(l.follow_up_at!)}`, text: l.name, tone: l.follow_up_at! < now ? "danger" : "neutral", note: l.follow_up_at! < now ? "due" : undefined });
  const edit = ready && w.can("tasks.edit"); const pill = (o: Search, on: boolean, text: string) => <Link key={text} href={link(o)} aria-current={on ? "true" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{text}</Link>;
  return (
    <div data-wide>
      <PageHeader title="Calendar" description="Campaigns, posts, tasks, appointments and follow-ups that you can see, in one place." action={edit && <ButtonLink href={`${base}/new`}>Add to calendar</ButtonLink>} />
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2">
        <nav aria-label="What to show" className="flex flex-wrap gap-1.5">{pill({ show: "" }, !show, "Everything")}{kinds.filter((k) => k[2]).map((k) => pill({ show: k[0] }, show === k[0], k[1]))}</nav>
        {brands.data!.length > 1 && <nav aria-label="Brand" className="flex flex-wrap gap-1.5">{pill({ brand: "" }, !brand, "All brands")}{brands.data!.map((x) => pill({ brand: x.id }, brand === x.id, x.name))}</nav>}
      </div>
      {[a, b, c, d, v].some((r) => r.data!.length === MOST) && <p className="mb-4 text-sm text-muted">There’s too much this month to show all of it. Choose a brand or one kind.</p>}
      <Month month={month} today={today} days={by} label={`Calendar for ${monthName(month)}`} empty="Nothing planned this month." link={(m) => link({ month: m ?? "" })} add={edit ? { href: (day) => `${base}/new?date=${day}`, label: "Add to calendar" } : undefined} />
    </div>
  );
}
