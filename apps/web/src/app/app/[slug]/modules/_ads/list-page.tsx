import Link from "next/link";
import type { AdPlatform } from "@vorynto/poster/ads";
import { Badge, ButtonLink, cx, Empty, Notice, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { AD_SITES, adState } from "@/lib/ads";
import { date, money } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import Locked from "../[key]/page";
const PAGE = 30; const filters = [["", "All"], ["draft", "Drafts"], ["in_review", "In review"], ["approved", "Ready to set up"], ["live", "Running"], ["ended", "Ended"], ["archived", "Archived"]] as const;
export async function AdList({ slug, platform, q }: { slug: string; platform: AdPlatform; q: { status?: string; page?: string } }) {
  const w = await getWorkspace(slug), f = w.feature(`module.${platform}`); if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: platform })} />;
  const base = `/app/${slug}/modules/${platform}`, site = AD_SITES[platform], status = filters.find((x) => x[0] === q.status)?.[0] ?? "", page = Math.min(100, Math.max(1, Number(q.page) || 1)), manage = w.can(`${platform}.manage`);
  let rows = w.db.from("ad_plans").select("id, name, status, daily_budget_minor, from_day, to_day, brands(name)").eq("tenant_id", w.tenant.id).eq("platform", platform).order("updated_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  rows = status === "draft" ? rows.in("status", ["writing", "draft", "changes_requested"]) : status ? rows.eq("status", status) : rows.neq("status", "archived"); const { data, error } = await rows; if (error) throw new Error(error.message);
  const link = (s: string, p = 1) => { const u = new URLSearchParams({ ...(s ? { status: s } : {}), ...(p > 1 ? { page: String(p) } : {}) }); return u.size ? `${base}?${u}` : base; };
  return (
    <><PageHeader title={site.name} description={`Write the ad, agree the budget, then run it in ${site.tool} and see what the results say.`} action={<div className="flex items-center gap-3"><ReleaseBadge status={f.release_status} />{manage && <ButtonLink href={`${base}/new`}>New plan</ButtonLink>}</div>} />
      <div className="mb-5"><Notice>Your {site.company} account isn’t connected. Nothing here starts, stops or changes an ad, and results are the ones you type in.</Notice></div>
      <nav aria-label="Filter by status" className="mb-3 flex flex-wrap gap-1.5">{filters.map(([k, label]) => <Link key={k} href={link(k)} aria-current={status === k ? "page" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", status === k ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{label}</Link>)}</nav>
      <Panel>{data.length ? <ul className="-my-3 divide-y">{data.slice(0, PAGE).map((p) => { const s = adState(p.status); return <li key={p.id}><Link href={`${base}/${p.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{p.name}</span><span className="block text-sm text-muted">{p.brands?.name}, {money(p.daily_budget_minor)} a day, {date(p.from_day)} to {date(p.to_day)}</span></span><Badge tone={s.tone}>{s.label}</Badge></Link></li>; })}</ul>
        : <Empty title={status ? "Nothing here" : "No plans yet"}>{status ? "No plans match this filter." : manage ? `Plan your first ${site.company} ad. It costs nothing until you run it.` : "Plans your team makes appear here."}</Empty>}</Panel>
      {(page > 1 || data.length > PAGE) && <div className="mt-6 flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link(status, page - 1)}>Newer</ButtonLink> : <span />}{data.length > PAGE && <ButtonLink variant="secondary" size="sm" href={link(status, page + 1)}>Older</ButtonLink>}</div>}</>
  );
}
