import Link from "next/link";
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { COMMAND_STATUS } from "@/lib/command";
import { dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { activeBrands, getTeam } from "../../tasks/data";
import { aiStatus } from "../poster_design/brief";
import Locked from "../[key]/page";
import { AskForm } from "./ask-form";
export const metadata = { title: "AI Command Center" };
const PAGE = 20;
export default async function CommandCenter({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const f = w.feature("module.command_center");
  if (!f?.has_access || f.release_status === "in_development") return <Locked params={Promise.resolve({ slug, key: "command_center" })} />;
  const base = `/app/${slug}/modules/command_center`; const page = Math.min(500, Math.max(1, Number((await searchParams).page) || 1)); const may = w.can("agents.execute");
  const [{ data, count, error }, brands, team, ai, facts] = await Promise.all([
    w.db.from("commands").select("id, request, status, created_at, created_by, brands(name)", { count: "exact" }).eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1),
    activeBrands(w), getTeam(w), aiStatus(w), w.db.from("knowledge_facts").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id),
  ]); if (error && error.code !== "PGRST103") throw new Error(error.message);
  const credits = w.feature("ai_credits"), smart = ai.ai_ready && Boolean(credits?.can_consume);
  return (
    <><PageHeader title="AI Command Center" description="Ask for work in plain words. You see the plan first, and nothing starts until you approve it." action={<ReleaseBadge status={f.release_status} />} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          {!may ? <Notice>Your role can’t ask for work here. An administrator can change that.</Notice> : <Panel>{brands.length ? <AskForm slug={slug} brands={brands} /> : <Empty title="Add a brand first">Work is planned for a brand, with its colours and tone of voice.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty>}</Panel>}
          {may && <Panel title="Requests">{data?.length ? <ul className="-my-2 divide-y">{data.map((c) => { const [label, tone] = COMMAND_STATUS[c.status]!; return (
            <li key={c.id}><Link href={`${base}/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-link"><span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium break-words">{c.request}</span><span className="block text-sm text-muted">{c.brands?.name}, {dateTime(c.created_at)}, {team.name(c.created_by)}</span></span><Badge tone={tone}>{label}</Badge></Link></li>); })}</ul>
            : <Empty title={page > 1 ? "Nothing on this page" : "No requests yet"}>{page > 1 ? <Link href={base} className="text-link underline">Go to the newest</Link> : "What you ask for, and what came of it, stays here."}</Empty>}
            {(count ?? 0) > PAGE && <nav aria-label="Pages" className="mt-5 flex justify-between border-t pt-4 text-sm">{page > 1 ? <Link href={`${base}?page=${page - 1}`} className="text-link underline">Newer</Link> : <span />}{page * PAGE < (count ?? 0) && <Link href={`${base}?page=${page + 1}`} className="text-link underline">Older</Link>}</nav>}</Panel>}
        </div>
        <div className="space-y-5">
          <Panel title="Facts about your business"><p className="text-sm text-muted">{facts.count ? `${number(facts.count)} saved. The ones that match your words are used when you ask.` : "Save your products, prices and common questions, and they’re used when you ask."}</p><div className="mt-4"><ButtonLink size="sm" variant="secondary" href={`${base}/facts`}>{facts.count ? "Open facts" : "Add facts"}</ButtonLink></div></Panel>
          <Panel title="How plans are made"><p className="text-sm text-muted">{smart ? "AI reads your request and writes the plan. Each plan uses one AI credit." : !ai.ai_ready ? "AI isn’t switched on, so only simple requests in English are understood. They use no AI credits." : "You have no AI credits left, so only simple requests in English are understood. They’re free."}</p>
            {credits?.has_access && <p className="mt-3 text-sm">AI credits left: <span className="font-semibold tabular-nums">{credits.is_unlimited ? "Unlimited" : number(credits.remaining ?? 0)}</span></p>}
            {!ai.ai_ready && ai.external_offered && !ai.allow_external && <p className="mt-3 text-sm text-muted">Your company hasn’t allowed outside AI providers. {w.can("settings.manage") ? <Link href={`/app/${slug}/settings#ai`} className="text-link underline">Review the setting</Link> : "An administrator can change this in Settings."}</p>}</Panel>
        </div>
      </div></>
  );
}
