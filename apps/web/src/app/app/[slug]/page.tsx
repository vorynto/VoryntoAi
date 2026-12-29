import Link from "next/link";
import { Badge, Meter, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { dateTime, humanize, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { due } from "@/lib/tasks";
export default async function Dashboard({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const base = `/app/${w.tenant.slug}`;
  const today = indiaDay(new Date());
  const [{ data: tasks }, { data: activity }, { data: posts }, { data: calls }, { data: todo }] = await Promise.all([
    w.db.from("onboarding_tasks").select("*").eq("tenant_id", w.tenant.id).order("sort_order"),
    w.can("audit.view") ? w.db.from("audit_logs").select("id, action, created_at, actor_type").eq("tenant_id", w.tenant.id).order("id", { ascending: false }).limit(6) : Promise.resolve({ data: null }),
    w.can("social.view") && w.feature("module.social")?.has_access ? w.db.from("social_posts").select("id, title, scheduled_at").eq("tenant_id", w.tenant.id).eq("status", "approved").lte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(5) : Promise.resolve({ data: null }),
    w.can("leads.view") && w.feature("module.crm")?.has_access ? w.db.from("leads").select("id, name, follow_up_at, follow_up_note").eq("tenant_id", w.tenant.id).eq("assigned_to", w.user.id).lte("follow_up_at", new Date().toISOString()).order("follow_up_at").limit(5) : Promise.resolve({ data: null }),
    w.db.from("tasks").select("id, title, due_day").eq("tenant_id", w.tenant.id).eq("assigned_to", w.user.id).neq("status", "done").lte("due_day", today).order("due_day").limit(5)]);
  const open = (tasks ?? []).filter((t) => !t.completed_at); const mods = w.entitlements.filter((e) => e.category === "module");
  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="grid gap-5">
        {posts && posts.length > 0 && <Panel title="Ready to post" description="Approved, and their time has come."><ul className="divide-y text-sm">{posts.map((p) => <li key={p.id}><Link href={`${base}/modules/social/${p.id}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 hover:text-link"><span className="min-w-0 font-medium break-words">{p.title}</span><span className="whitespace-nowrap text-muted">{dateTime(p.scheduled_at)}</span></Link></li>)}</ul></Panel>}
        {calls && calls.length > 0 && <Panel title="Follow up now" description="Your leads with a follow-up due."><ul className="divide-y text-sm">{calls.map((l) => <li key={l.id}><Link href={`${base}/modules/crm/${l.id}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 hover:text-link"><span className="min-w-0 break-words"><span className="font-medium">{l.name}</span>{l.follow_up_note && <span className="text-muted">: {l.follow_up_note}</span>}</span><span className="whitespace-nowrap text-muted">{dateTime(l.follow_up_at)}</span></Link></li>)}</ul></Panel>}
        {todo && todo.length > 0 && <Panel title="Your tasks for today" action={<Link href={`${base}/tasks`} className="text-sm font-semibold text-link">See all</Link>}><ul className="divide-y text-sm">{todo.map((t) => { const d = due(t.due_day, today)!; return <li key={t.id}><Link href={`${base}/tasks/${t.id}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 hover:text-link"><span className="min-w-0 font-medium break-words">{t.title}</span><span className={d.late ? "text-danger" : "text-muted"}>{d.text}</span></Link></li>; })}</ul></Panel>}
        {open.length > 0 && <Panel title="Finish setting up" description={`${(tasks?.length ?? 0) - open.length} of ${tasks?.length} done`}><ul className="divide-y">{tasks!.map((t) => <li key={t.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"><div className={t.completed_at ? "text-muted" : ""}><p className="font-medium">{t.title}</p><p className="text-sm text-muted">{t.description}</p></div>{t.completed_at ? <Badge tone="good">Done</Badge> : <Link href={`${base}/${t.href}`} className="font-semibold whitespace-nowrap text-link">Start</Link>}</li>)}</ul></Panel>}
        <div className="grid gap-5 sm:grid-cols-3">{w.entitlements.filter((e) => e.category === "workspace").map((e) => <div key={e.feature_key} className="rounded-xl border bg-surface p-5"><p className="text-sm text-muted">{e.name}</p><p className="mt-1 mb-3 text-2xl font-bold tabular-nums">{number(e.consumed)}<span className="text-base font-normal text-muted"> of {e.is_unlimited ? "unlimited" : number(e.limit_value ?? 0)}</span></p>{!e.is_unlimited && <Meter used={e.consumed} limit={e.limit_value ?? 0} label={e.name} />}</div>)}</div>
        <Panel title="Your modules" description="What your plan includes, and whether it has been released."><ul className="grid gap-x-8 sm:grid-cols-2">{mods.map((e) => <li key={e.feature_key} className="border-t"><Link href={`${base}/modules/${e.feature_key.replace("module.", "")}`} className="flex items-center justify-between gap-3 py-3 text-sm font-medium hover:text-link"><span className={e.has_access ? "" : "text-muted"}>{e.name}</span>{e.has_access ? <ReleaseBadge status={e.release_status} /> : <Badge>Not in plan</Badge>}</Link></li>)}</ul></Panel>
        {activity && <Panel title="Recent activity" action={<Link href={`${base}/activity`} className="text-sm font-semibold text-link">See all</Link>}><ul className="divide-y text-sm">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4 py-2.5"><span>{humanize(a.action)}</span><span className="whitespace-nowrap text-muted">{dateTime(a.created_at)}</span></li>)}</ul></Panel>}
      </div>
    </>
  );
}
