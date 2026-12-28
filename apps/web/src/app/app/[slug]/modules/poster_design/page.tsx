import Link from "next/link";
import { format } from "@vorynto/poster/model";
import { ButtonLink, Empty, Meter, PageHeader, Panel, ReleaseBadge, StatusBadge } from "@/components/ui";
import { date, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import Locked from "../[key]/page";
export const metadata = { title: "Posters" };
const PAGE = 24;
const views = [["", "All"], ["draft", "Drafts"], ["in_review", "In review"], ["approved", "Approved"], ["archived", "Archived"]] as const;
export default async function Posters({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ view?: string; page?: string }> }) {
  const { slug } = await params; const q = await searchParams; const w = await getWorkspace(slug); const f = w.feature("module.poster_design");
  if (!f?.has_access) return <Locked params={Promise.resolve({ slug, key: "poster_design" })} />;
  const base = `/app/${slug}/modules/poster_design`; const view = views.find((v) => v[0] === q.view)?.[0] ?? ""; const page = Math.min(500, Math.max(1, Number(q.page) || 1)); const quota = w.feature("poster_generations");
  let query = w.db.from("designs").select("id, name, status, format, current_version_id, updated_at, brands(name)").eq("tenant_id", w.tenant.id).order("updated_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  query = view === "draft" ? query.in("status", ["draft", "changes_requested"]) : view ? query.eq("status", view) : query.neq("status", "archived");
  const { data, error } = await query; if (error) throw new Error(error.message);
  const rows = data.slice(0, PAGE); const link = (p: number) => `${base}?${new URLSearchParams({ ...(view ? { view } : {}), page: String(p) })}`;
  return (
    <>
      <PageHeader title="Posters" description="Turn a short brief into on-brand posters, edit them, and get them approved." action={<div className="flex items-center gap-3"><ReleaseBadge status={f.release_status} />{w.can("creative.edit") && <ButtonLink href={`${base}/new`}>New poster</ButtonLink>}</div>} />
      {quota && <div className="mb-6 max-w-sm text-sm"><p className="mb-1.5 flex justify-between"><span>Posters this month</span><span className="tabular-nums">{number(quota.consumed)}{quota.is_unlimited ? "" : ` of ${number(quota.limit_value ?? 0)}`}</span></p>{!quota.is_unlimited && <Meter used={quota.consumed} limit={quota.limit_value ?? 0} label="Posters used this month" />}</div>}
      <nav aria-label="Filter posters" className="mb-5 flex flex-wrap gap-1.5">{views.map(([k, label]) => <Link key={k} href={k ? `${base}?view=${k}` : base} aria-current={view === k ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${view === k ? "bg-tint text-link" : "text-muted hover:bg-sunken"}`}>{label}</Link>)}</nav>
      {rows.length ? <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rows.map((d) => (
        <li key={d.id}><Link href={`${base}/${d.id}`} className="group block overflow-hidden rounded-xl border bg-surface hover:border-muted">
          <span className="grid h-56 place-items-center bg-sunken p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, per-user images; the optimiser would cache them publicly */}
            {d.current_version_id ? <img src={`/api/designs/preview/${d.current_version_id}`} alt="" loading="lazy" className="max-h-48 max-w-full rounded shadow-sm" /> : <span className="text-sm text-muted">{d.status === "generating" ? "Being made" : "No poster"}</span>}
          </span>
          <span className="block border-t p-4"><span className="flex items-start justify-between gap-3"><span className="min-w-0 truncate font-semibold">{d.name}</span><StatusBadge status={d.status} /></span><span className="mt-1 block truncate text-sm text-muted">{d.brands?.name}, {format(d.format)?.name}, {date(d.updated_at)}</span></span>
        </Link></li>))}</ul>
        : <Panel><Empty title={view ? "Nothing here" : "No posters yet"}>{view ? "No posters match this filter." : w.can("creative.edit") ? <>Write a short brief and you’ll get three designs to choose from.<div className="mt-4"><ButtonLink href={`${base}/new`} size="sm">New poster</ButtonLink></div></> : "Posters your team makes will appear here."}</Empty></Panel>}
      {(page > 1 || data.length > PAGE) && <div className="mt-6 flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link(page - 1)}>Newer</ButtonLink> : <span />}{data.length > PAGE && <ButtonLink variant="secondary" size="sm" href={link(page + 1)}>Older</ButtonLink>}</div>}
    </>
  );
}
