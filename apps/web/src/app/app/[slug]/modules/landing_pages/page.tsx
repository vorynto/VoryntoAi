import Link from "next/link";
import { Badge, ButtonLink, Empty, Meter, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import Locked from "../[key]/page";
import { getTotals } from "./data";
export const metadata = { title: "Landing pages" };
export default async function LandingPages({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.landing_pages");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "landing_pages" })} />;
  const manage = w.can("landing_pages.manage"); const base = `/app/${slug}/modules/landing_pages`; const quota = w.feature("landing_pages");
  const title = <PageHeader title="Landing pages" description="One page for each campaign, with enquiries going straight into your leads." action={<div className="flex flex-wrap items-center gap-3"><ReleaseBadge status={f.release_status} />{manage && <><ButtonLink variant="secondary" href={`${base}/address`}>Your own web address</ButtonLink><ButtonLink href={`${base}/new`}>New page</ButtonLink></>}</div>} />;
  if (!manage) return <>{title}<Panel><Empty title="Your role doesn’t include landing pages">Ask an administrator if you need them.</Empty></Panel></>;
  const [{ data, error }, totals] = await Promise.all([w.db.from("landing_pages").select("id, name, slug, version, published_draft, published_version_id, blocked_at, brands(name)").eq("tenant_id", w.tenant.id).order("updated_at", { ascending: false }).limit(200), getTotals(w)]); if (error) throw new Error(error.message);
  return (
    <>{title}
      {quota && <div className="mb-5 max-w-xs text-sm">{quota.has_access ? <><p className="mb-1.5 flex justify-between"><span>Pages live now</span><span className="tabular-nums">{number(quota.consumed)}{quota.is_unlimited ? "" : ` of ${number(quota.limit_value ?? 0)}`}</span></p>{!quota.is_unlimited && <Meter used={quota.consumed} limit={quota.limit_value ?? 0} label="Pages live now" />}</> : <p className="text-muted">Your plan has no live pages yet. You can build drafts, and publish once you add some.</p>}</div>}
      <Panel>{data.length ? <ul className="-my-3 divide-y">{data.map((p) => { const t = totals(p.id), live = Boolean(p.published_version_id) && !p.blocked_at; return (
        <li key={p.id}><Link href={`${base}/${p.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{p.name}</span><span className="block text-sm break-words text-muted">{p.brands?.name}, /p/{p.slug}</span></span>
          <span className="flex flex-wrap items-center gap-3 text-sm text-muted">{(live || t.views > 0) && <span className="tabular-nums">{number(t.views)} views, {number(t.enquiries)} enquiries in 30 days</span>}{live && p.published_draft !== p.version && <Badge tone="warn">Unpublished changes</Badge>}<Badge tone={p.blocked_at ? "danger" : live ? "good" : "neutral"}>{p.blocked_at ? "Taken down" : live ? "Live" : "Draft"}</Badge></span></Link></li>); })}</ul>
        : <Empty title="No landing pages yet">Start from a ready-made layout, write it in your own words, and publish when you’re happy with it.<div className="mt-4"><ButtonLink size="sm" href={`${base}/new`}>Make a page</ButtonLink></div></Empty>}</Panel>
    </>
  );
}
