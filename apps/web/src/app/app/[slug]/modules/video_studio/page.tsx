import Link from "next/link";
import { Badge, ButtonLink, cx, Empty, PageHeader, Panel, ReleaseBadge } from "@/components/ui";
import { VIDEO_SHAPES, type VideoShape } from "@vorynto/poster/video";
import { date, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { videoState } from "@/lib/video";
import Locked from "../[key]/page";
export const metadata = { title: "AI Video Studio" };
const PAGE = 24; const filters = [["", "All"], ["draft", "Drafts"], ["in_review", "In review"], ["approved", "Ready to download"], ["archived", "Archived"]] as const;
export default async function Videos({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string; page?: string }> }) {
  const { slug } = await params, q = await searchParams; const w = await getWorkspace(slug), f = w.feature("module.video_studio"); if (!f?.has_access || f.release_status === "in_development" || !w.can("creative.view")) return <Locked params={Promise.resolve({ slug, key: "video_studio" })} />;
  const base = `/app/${slug}/modules/video_studio`, status = filters.find((x) => x[0] === q.status)?.[0] ?? "", page = Math.min(100, Math.max(1, Number(q.page) || 1)), edit = w.can("video.edit");
  let rows = w.db.from("videos").select("id, name, status, shape, updated_at, brands(name), video_renders!video_renders_tenant_id_video_id_fkey(id, status, created_at)").eq("tenant_id", w.tenant.id).order("updated_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  rows = status === "draft" ? rows.in("status", ["writing", "draft", "changes_requested"]) : status ? rows.eq("status", status) : rows.neq("status", "archived"); const { data, error } = await rows; if (error) throw new Error(error.message);
  const link = (s: string, p = 1) => { const u = new URLSearchParams({ ...(s ? { status: s } : {}), ...(p > 1 ? { page: String(p) } : {}) }); return u.size ? `${base}?${u}` : base; };
  const left = (k: string, one: string) => { const e = w.feature(k); return e?.has_access && !e.is_unlimited ? `${number(e.remaining ?? 0)} ${one}` : ""; }; const remaining = [left("video_generations", "videos"), left("video_render_minutes", "rendering minutes")].filter(Boolean).join(" and ");
  return (
    <><PageHeader title={f.name} description="Short videos from your own pictures, clips, words and sound." action={<div className="flex items-center gap-3"><ReleaseBadge status={f.release_status} />{edit && <ButtonLink href={`${base}/new`}>New video</ButtonLink>}</div>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">{filters.map(([k, label]) => <Link key={k} href={link(k)} aria-current={status === k ? "page" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", status === k ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{label}</Link>)}</nav>{remaining && <p className="text-sm text-muted">{remaining} left this month</p>}</div>
      {data.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.slice(0, PAGE).map((v) => { const s = videoState(v.status), made = v.video_renders.filter((r) => r.status === "ready").sort((a, b) => b.created_at.localeCompare(a.created_at))[0], making = v.video_renders.some((r) => r.status === "making"); return (
        <li key={v.id}><Link href={`${base}/${v.id}`} className="block overflow-hidden rounded-xl border bg-surface hover:border-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
          <span className="grid h-48 place-items-center bg-sunken p-3">{made ? <img src={`/api/videos/${v.id}/file/${made.id}?cover=1`} alt="" loading="lazy" className="max-h-42 max-w-full rounded" /> : <span className="text-sm text-muted">{making ? "Being made" : "Not made yet"}</span>}</span>
          <span className="block p-4"><span className="flex items-start justify-between gap-3"><span className="min-w-0 font-medium break-words">{v.name}</span><Badge tone={s.tone}>{s.label}</Badge></span><span className="mt-1 block text-sm text-muted">{v.brands?.name}, {VIDEO_SHAPES[v.shape as VideoShape].name.split(",")[0]!.toLowerCase()}, {date(v.updated_at)}</span></span></Link></li>); })}</ul>
        : <Panel><Empty title={status ? "Nothing here" : "No videos yet"}>{status ? "No videos match this filter." : edit ? "Make your first one from a few lines and a photo or two." : "Videos your team makes appear here."}</Empty></Panel>}
      {(page > 1 || data.length > PAGE) && <div className="mt-6 flex justify-between">{page > 1 ? <ButtonLink variant="secondary" size="sm" href={link(status, page - 1)}>Newer</ButtonLink> : <span />}{data.length > PAGE && <ButtonLink variant="secondary" size="sm" href={link(status, page + 1)}>Older</ButtonLink>}</div>}</>
  );
}
