import Link from "next/link";
import { ButtonLink, cx, Empty, PageHeader } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { STATUS } from "@/lib/tasks";
import { TaskCard } from "./card";
import { activeBrands, getTeam, OPEN_FIELDS } from "./data";
export const metadata = { title: "Tasks" };
const MOST = 200;
export default async function Tasks({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ show?: string; brand?: string }> }) {
  const w = await getWorkspace((await params).slug); const q = await searchParams; const slug = w.tenant.slug, base = `/app/${slug}/tasks`; const seeAll = w.can("tasks.view"), edit = w.can("tasks.edit"); const all = seeAll && q.show === "all"; const brand = q.brand && UUID.test(q.brand) ? q.brand : null;
  const list = () => { let x = w.db.from("tasks").select(OPEN_FIELDS).eq("tenant_id", w.tenant.id); if (!all) x = x.eq("assigned_to", w.user.id); if (brand) x = x.eq("brand_id", brand); return x; };
  const [open, done, team, brands] = await Promise.all([
    list().neq("status", "done").order("due_day", { nullsFirst: false }).order("created_at").limit(MOST + 1),
    list().eq("status", "done").order("completed_at", { ascending: false }).limit(20), getTeam(w), activeBrands(w)]);
  if (open.error ?? done.error) throw new Error((open.error ?? done.error)!.message);
  const today = indiaDay(new Date()); const rows = [...open.data!.slice(0, MOST), ...done.data!];
  const link = (show: string | null, b: string | null) => { const p = new URLSearchParams(); if (show) p.set("show", show); if (b) p.set("brand", b); return `${base}${p.size ? `?${p}` : ""}`; };
  const pill = (href: string, on: boolean, text: string) => <Link key={href} href={href} aria-current={on ? "true" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", on ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{text}</Link>;
  return (
    <><PageHeader title="Tasks" action={edit && <ButtonLink href={`${base}/new`}>New task</ButtonLink>} />
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2">
        {seeAll && <nav aria-label="Whose tasks" className="flex flex-wrap gap-1.5">{pill(link(null, brand), !all, "My tasks")}{pill(link("all", brand), all, "Everyone")}</nav>}
        {brands.length > 1 && <nav aria-label="Brand" className="flex flex-wrap gap-1.5">{pill(link(all ? "all" : null, null), !brand, "All brands")}{brands.map((b) => pill(link(all ? "all" : null, b.id), brand === b.id, b.name))}</nav>}
      </div>
      {open.data!.length > MOST && <p className="mb-4 text-sm text-muted">Showing the {MOST} due soonest.</p>}
      {rows.length === 0 ? <Empty title={all ? "No tasks yet" : "Nothing on your list"}>{edit ? "Add a task and choose who does it. They’ll be told straight away." : "Tasks given to you will appear here."}</Empty>
        : <div className="grid items-start gap-5 lg:grid-cols-3">{Object.entries(STATUS).map(([key, name]) => { const mine = rows.filter((t) => t.status === key); return (
          <section key={key} aria-labelledby={`c-${key}`} className="rounded-xl bg-sunken p-3"><h2 id={`c-${key}`} className="mb-3 px-1 text-sm font-semibold">{name}{key !== "done" && <span className="ml-1.5 font-normal text-muted">{mine.length}</span>}</h2>
            {mine.length ? <ul className="space-y-3">{mine.map((t) => <TaskCard key={t.id} t={t} slug={slug} today={today} who={all ? team.name(t.assigned_to) : undefined} act={edit || t.assigned_to === w.user.id} />)}</ul> : <p className="px-1 pb-2 text-sm text-muted">{key === "done" ? "Nothing finished yet." : "Nothing here."}</p>}</section>); })}</div>}</>
  );
}
