import Link from "next/link";
import { TileIcon } from "@/components/icon";
import { Badge, ButtonLink, Empty, Meter, Metric, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { dateTime, humanize, money, number } from "@/lib/format";
import { label, SOURCES } from "@/lib/leads";
import { moduleOf } from "@/lib/nav";
import { addDays, buckets, change, costPerLead, type Report } from "@/lib/report";
import { getWorkspace } from "@/lib/session";
import { due } from "@/lib/tasks";
import { LeadChart } from "./modules/analytics/chart";

const none = "–", rupees = (n: number) => money(Math.round(n / 100) * 100), nothing = Promise.resolve({ data: null });
const row = "item hover:border-brand";
export default async function Dashboard({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug), base = `/app/${w.tenant.slug}`, t = w.tenant.id, now = new Date().toISOString(), today = indiaDay(new Date());
  const has = (k: string) => { const f = w.feature(`module.${k}`); return Boolean(f?.has_access && f.release_status !== "in_development"); };
  const crm = has("crm") && w.can("leads.view"), social = has("social") && w.can("social.view"), reports = has("analytics") && w.can("analytics.view"), command = has("command_center") && w.can("agents.execute");
  const [{ data: person }, { data: tasks }, { data: activity }, { data: posts }, { data: calls }, { data: todo }, report, { data: leads }, { data: latest }, planned, asked] = await Promise.all([
    w.db.from("profiles").select("full_name").eq("id", w.user.id).maybeSingle(),
    w.db.from("onboarding_tasks").select("*").eq("tenant_id", t).order("sort_order"),
    w.can("audit.view") ? w.db.from("audit_logs").select("id, action, created_at, actor_type").eq("tenant_id", t).order("id", { ascending: false }).limit(5) : nothing,
    social ? w.db.from("social_posts").select("id, title, scheduled_at").eq("tenant_id", t).eq("status", "approved").lte("scheduled_at", now).order("scheduled_at").limit(5) : nothing,
    crm ? w.db.from("leads").select("id, name, follow_up_at, follow_up_note").eq("tenant_id", t).eq("assigned_to", w.user.id).lte("follow_up_at", now).order("follow_up_at").limit(5) : nothing,
    w.db.from("tasks").select("id, title, due_day").eq("tenant_id", t).eq("assigned_to", w.user.id).neq("status", "done").lte("due_day", today).order("due_day").limit(5),
    reports ? w.db.rpc("marketing_report", { p_tenant: t, p_from: addDays(today, -29), p_to: today, p_brand: null as unknown as string }) : null,
    crm ? w.db.from("leads").select("id, name, source, interest, lead_stages(name)").eq("tenant_id", t).order("created_at", { ascending: false }).limit(4) : nothing,
    social ? w.db.from("social_posts").select("id, title, status, scheduled_at").eq("tenant_id", t).order("updated_at", { ascending: false }).limit(4) : nothing,
    social ? w.db.from("social_posts").select("id", { count: "exact", head: true }).eq("tenant_id", t).eq("status", "approved").gt("scheduled_at", now) : null,
    social ? w.db.from("social_posts").select("id", { count: "exact", head: true }).eq("tenant_id", t).eq("status", "in_review") : null]);
  if (report?.error) throw new Error(report.error.message);
  const r = report?.data as unknown as Report | undefined, n = r?.now, b = r?.before, cost = n ? costPerLead(n.spend, n.leads) : null, before = b ? costPerLead(b.spend, b.leads) : null;
  const open = (tasks ?? []).filter((x) => !x.completed_at), mods = w.entitlements.filter((e) => e.category === "module");
  const limits = [...w.entitlements.filter((e) => e.category === "usage" && e.has_access && !e.is_unlimited && (e.limit_value ?? 0) > 0), ...w.entitlements.filter((e) => e.category === "workspace" && !e.is_unlimited)].sort((x, y) => y.consumed / (y.limit_value || 1) - x.consumed / (x.limit_value || 1)).slice(0, 4);
  const first = person?.full_name?.trim().split(/\s+/)[0], why = has("analytics") ? "Your role doesn’t include reports" : "Not in your plan";
  return (
    <>
      <PageHeader title={first ? `Good to see you, ${first}.` : "Good to see you."} description={r ? "Here is your marketing over the last 30 days." : "Here is what’s happening in your workspace."} action={command && <ButtonLink href={`${base}/modules/command_center`}>Open AI Command Center</ButtonLink>} />
      <div className="grid gap-[18px]">
        {open.length > 0 ? <Panel title="Finish setting up" description={`${(tasks?.length ?? 0) - open.length} of ${tasks?.length} done`}><ul className="grid gap-2.5 md:grid-cols-2">{tasks!.map((x) => <li key={x.id} className="item"><div className={`min-w-0 flex-1 ${x.completed_at ? "text-muted" : ""}`}><p className="font-semibold">{x.title}</p><p className="text-sm text-muted">{x.description}</p></div>{x.completed_at ? <Badge tone="good">Done</Badge> : <Link href={`${base}/${x.href}`} className="font-semibold whitespace-nowrap text-link">Start</Link>}</li>)}</ul></Panel>
          : command && <section className="glow flex items-center justify-between gap-6 overflow-hidden rounded-[15px] border p-[17px] sm:p-[26px]"><div><h2 className="text-[21px]">What should we work on next?</h2><p className="mt-2 mb-4 text-muted">Describe the work in plain words. You see the plan first, and nothing starts until you approve it.</p><ButtonLink size="sm" href={`${base}/modules/command_center`}>Start a task</ButtonLink></div><div aria-hidden="true" className="core small shrink-0 max-sm:hidden"><span>{w.tenant.name.charAt(0).toUpperCase()}</span></div></section>}
        <dl className="grid grid-cols-2 gap-[18px] xl:grid-cols-4">
          <Metric label="Ad spend" value={n?.spend_entries ? rupees(n.spend) : none} note={!n ? why : n.spend_entries ? "Entered by your team" : "Not entered yet"} />
          <Metric label="New leads" value={n && has("crm") ? number(n.leads) : none} note={!n ? why : has("crm") ? change(n.leads, b!.leads) : "Not in your plan"} />
          <Metric label="Cost per lead" value={cost === null ? none : rupees(cost)} note={!n ? why : cost === null ? "Needs spend and leads" : before === null ? "None before" : change(cost, before)} />
          <Metric label="Scheduled posts" value={planned ? number(planned.count ?? 0) : none} note={planned ? `${number(asked?.count ?? 0)} awaiting approval` : has("social") ? "Your role doesn’t include posts" : "Not in your plan"} />
        </dl>
        {(!!posts?.length || !!calls?.length || !!todo?.length) && <div className="grid items-start gap-[18px] lg:grid-cols-2">
          {!!posts?.length && <Panel title="Ready to post" description="Approved, and their time has come."><ul className="grid gap-2.5">{posts.map((p) => <li key={p.id}><Link href={`${base}/modules/social/${p.id}`} className={row}><span className="min-w-0 flex-1 font-semibold break-words">{p.title}</span><span className="text-sm text-muted">{dateTime(p.scheduled_at)}</span></Link></li>)}</ul></Panel>}
          {!!calls?.length && <Panel title="Follow up now" description="Your leads with a follow-up due."><ul className="grid gap-2.5">{calls.map((l) => <li key={l.id}><Link href={`${base}/modules/crm/${l.id}`} className={row}><span className="min-w-0 flex-1 break-words"><span className="font-semibold">{l.name}</span>{l.follow_up_note && <span className="text-muted">: {l.follow_up_note}</span>}</span><span className="text-sm text-muted">{dateTime(l.follow_up_at)}</span></Link></li>)}</ul></Panel>}
          {!!todo?.length && <Panel title="Your tasks for today" action={<Link href={`${base}/tasks`} className="text-sm font-semibold text-link">See all</Link>}><ul className="grid gap-2.5">{todo.map((x) => { const d = due(x.due_day, today)!; return <li key={x.id}><Link href={`${base}/tasks/${x.id}`} className={row}><span className="min-w-0 flex-1 font-semibold break-words">{x.title}</span><span className={`text-sm ${d.late ? "text-danger" : "text-muted"}`}>{d.text}</span></Link></li>; })}</ul></Panel>}
        </div>}
        <div className="grid items-start gap-[18px] lg:grid-cols-2">
          {reports && has("crm") && <Panel title="Campaign performance" description="New leads, last 30 days" action={<Link href={`${base}/modules/analytics`} className="text-sm font-semibold text-link">View report</Link>}>{n?.leads ? <LeadChart data={buckets(r!.days)} /> : <Empty title="No leads in the last 30 days">The chart fills as enquiries arrive.</Empty>}</Panel>}
          <Panel title="Plan usage" description="What you have used so far." action={<Link href={`${base}/usage`} className="text-sm font-semibold text-link">See all</Link>}>{limits.length ? <ul className="grid gap-4">{limits.map((e) => <li key={e.feature_key}><p className="mb-1.5 flex justify-between gap-3 text-sm"><span>{e.name}</span><span className="text-muted tabular-nums">{number(e.consumed)} of {number(e.limit_value ?? 0)}</span></p><Meter used={e.consumed} limit={e.limit_value ?? 0} label={e.name} /></li>)}</ul> : <p className="text-sm text-muted">Nothing in your plan has a limit.</p>}{w.can("billing.view") && <ButtonLink href={`${base}/billing`} size="sm" variant="secondary" className="mt-5">Manage subscription</ButtonLink>}</Panel>
          {leads && <Panel title="Recent leads" action={<Link href={`${base}/modules/crm`} className="text-sm font-semibold text-link">See all</Link>}>{leads.length ? <ul className="grid gap-2.5">{leads.map((l) => <li key={l.id}><Link href={`${base}/modules/crm/${l.id}`} className={row}><span className="avatar" aria-hidden="true">{l.name.charAt(0).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{l.name}</span><span className="block text-sm break-words text-muted">{l.interest || label(SOURCES, l.source)}</span></span><Badge tone="good">{l.lead_stages?.name}</Badge></Link></li>)}</ul> : <Empty title="No leads yet">Add one by hand or share an enquiry form.</Empty>}</Panel>}
          {latest && <Panel title="Marketing activity" action={<Link href={`${base}/calendar`} className="text-sm font-semibold text-link">Open calendar</Link>}>{latest.length ? <ul className="grid gap-2.5">{latest.map((p) => <li key={p.id}><Link href={`${base}/modules/social/${p.id}`} className={row}><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{p.title}</span><span className="block text-sm text-muted">{p.scheduled_at ? dateTime(p.scheduled_at) : "No date yet"}</span></span><StatusBadge status={p.status} /></Link></li>)}</ul> : <Empty title="No posts yet">Posts you write appear here.</Empty>}</Panel>}
          {!!activity?.length && <Panel title="Recent activity" action={<Link href={`${base}/activity`} className="text-sm font-semibold text-link">See all</Link>}><ul className="divide-y text-sm">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4 py-2.5"><span>{humanize(a.action)}</span><span className="whitespace-nowrap text-muted">{dateTime(a.created_at)}</span></li>)}</ul></Panel>}
        </div>
        <section className="mt-2"><h2 className="mb-4 text-[21px]">Your services</h2><ul className="grid grid-cols-2 gap-[18px] md:grid-cols-3 xl:grid-cols-4">{mods.map((e) => { const m = moduleOf(e.feature_key); return <li key={e.feature_key}><Link href={`${base}/modules/${e.feature_key.replace("module.", "")}`} className="card block h-full"><TileIcon name={m.icon} /><span className="mt-2.5 mb-2 block font-bold">{m.label || e.name}</span>{!e.has_access ? <Badge>Locked</Badge> : e.release_status === "in_development" ? <Badge>In development</Badge> : <Badge tone="good">{e.release_status === "beta" ? "Included, beta" : "Included"}</Badge>}</Link></li>; })}</ul></section>
      </div>
    </>
  );
}
