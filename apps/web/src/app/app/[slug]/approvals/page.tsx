import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { Decision } from "../modules/poster_design/decision";
import { getChannels } from "../modules/social/data";
export const metadata = { title: "Approvals" };
export default async function Approvals({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); if (!w.can("creative.view") && !w.can("social.view")) notFound();
  const select = "id, entity_type, entity_id, version_id, title, note, status, requested_at, decided_at, decision_note, brands(name), requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)" as const;
  const from = () => w.db.from("approvals").select(select).eq("tenant_id", w.tenant.id);
  const [waiting, done] = await Promise.all([from().eq("status", "pending").order("requested_at").limit(50), from().neq("status", "pending").order("decided_at", { ascending: false }).limit(25)]);
  if (waiting.error ?? done.error) throw new Error((waiting.error ?? done.error)!.message);
  const ids = (k: "entity_id" | "version_id") => waiting.data!.filter((a) => a.entity_type === "post").map((a) => a[k]);
  const [posts, versions, channels] = ids("entity_id").length ? await Promise.all([w.db.from("social_posts").select("id, scheduled_at").in("id", ids("entity_id")), w.db.from("social_post_versions").select("id, captions, design_version_id, asset_id").in("id", ids("version_id")), getChannels(w)]) : [{ data: [] }, { data: [] }, []];
  const open = (a: { entity_type: string; entity_id: string }) => `/app/${slug}/modules/${a.entity_type === "post" ? "social" : "poster_design"}/${a.entity_id}`; const can = w.can("approvals.decide");
  return (
    <><PageHeader title="Approvals" description="Posters can’t be downloaded at full size, and posts can’t be marked as posted, until someone approves them." />
      <div className="grid gap-5">
        {waiting.data!.length ? waiting.data!.map((a) => { const post = a.entity_type === "post"; const v = versions.data?.find((x) => x.id === a.version_id); const at = posts.data?.find((x) => x.id === a.entity_id)?.scheduled_at; const picture = !post ? `/api/designs/preview/${a.version_id}?size=large` : v?.design_version_id ? `/api/designs/preview/${v.design_version_id}?size=large` : v?.asset_id ? `/api/assets/${v.asset_id}` : null; return (
          <section key={a.id} aria-label={a.title} className="grid gap-6 rounded-xl border bg-surface p-5 sm:grid-cols-[16rem_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
            <Link href={open(a)} className="grid min-h-28 place-items-center self-start rounded-lg bg-sunken p-3">{picture ? <img src={picture} alt={`${post ? "Picture for" : "Poster:"} ${a.title}`} className="max-h-72 max-w-full rounded shadow-sm" /> : <span className="text-sm text-muted">No picture</span>}</Link>
            <div className="space-y-4"><div><h2 className="text-lg"><Link href={open(a)}>{a.title}</Link></h2><p className="mt-1 text-sm text-muted">{post ? "Social post" : "Poster"} for {a.brands?.name}{post && at && `, to go out ${dateTime(at)}`}. Sent by {a.requester?.full_name || "a teammate"}, {dateTime(a.requested_at)}</p></div>
              {a.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 text-sm whitespace-pre-line">{a.note}</blockquote>}
              {v && <dl className="space-y-3 text-sm">{channels.filter((c) => c.key in (v.captions as object)).map((c) => <div key={c.key}><dt className="font-semibold">{c.name}</dt><dd className="mt-1 break-words whitespace-pre-line">{(v.captions as Record<string, string>)[c.key] || "No caption"}</dd></div>)}</dl>}
              {can ? <Decision slug={slug} approval={a.id} kind={post ? "post" : "design"} /> : <p className="text-sm text-muted">Waiting for someone who can approve.</p>}</div>
          </section>); }) : <Panel><Empty title="Nothing is waiting">Posters and posts sent for approval appear here.</Empty></Panel>}
        {done.data!.length > 0 && <Panel title="Recent decisions"><Table head={["Item", "Decision", "By", "When", "Note"]}>{done.data!.map((a) => <tr key={a.id}><td><Link href={open(a)} className="font-medium text-link">{a.title}</Link></td><td><StatusBadge status={a.status === "rejected" ? "changes_requested" : a.status} /></td><td>{a.decider?.full_name || "—"}</td><td className="whitespace-nowrap">{dateTime(a.decided_at)}</td><td className="max-w-xs">{a.decision_note || "—"}</td></tr>)}</Table></Panel>}
      </div></>
  );
}
