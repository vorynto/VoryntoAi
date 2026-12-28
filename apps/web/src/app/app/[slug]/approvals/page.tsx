import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeader, Panel, StatusBadge, Table } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { Decision } from "../modules/poster_design/decision";
export const metadata = { title: "Approvals" };
export default async function Approvals({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); if (!w.can("creative.view")) notFound();
  const select = "id, entity_id, version_id, title, note, status, requested_at, decided_at, decision_note, brands(name), requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)" as const;
  const from = () => w.db.from("approvals").select(select).eq("tenant_id", w.tenant.id);
  const [waiting, done] = await Promise.all([from().eq("status", "pending").order("requested_at").limit(50), from().neq("status", "pending").order("decided_at", { ascending: false }).limit(25)]);
  if (waiting.error ?? done.error) throw new Error((waiting.error ?? done.error)!.message);
  const poster = (id: string) => `/app/${slug}/modules/poster_design/${id}`; const can = w.can("approvals.decide");
  return (
    <><PageHeader title="Approvals" description="Nothing can be downloaded at full size until someone approves it." />
      <div className="grid gap-5">
        {waiting.data!.length ? waiting.data!.map((a) => (
          <section key={a.id} aria-label={a.title} className="grid gap-6 rounded-xl border bg-surface p-5 sm:grid-cols-[16rem_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
            <Link href={poster(a.entity_id)} className="grid place-items-center rounded-lg bg-sunken p-3"><img src={`/api/designs/preview/${a.version_id}?size=large`} alt={`Poster: ${a.title}`} className="max-h-72 max-w-full rounded shadow-sm" /></Link>
            <div className="space-y-4"><div><h2 className="text-lg"><Link href={poster(a.entity_id)}>{a.title}</Link></h2><p className="mt-1 text-sm text-muted">{a.brands?.name}. Sent by {a.requester?.full_name || "a teammate"}, {dateTime(a.requested_at)}</p></div>
              {a.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 text-sm whitespace-pre-line">{a.note}</blockquote>}
              {can ? <Decision slug={slug} approval={a.id} /> : <p className="text-sm text-muted">Waiting for someone who can approve.</p>}</div>
          </section>)) : <Panel><Empty title="Nothing is waiting">Posters sent for approval appear here.</Empty></Panel>}
        {done.data!.length > 0 && <Panel title="Recent decisions"><Table head={["Poster", "Decision", "By", "When", "Note"]}>{done.data!.map((a) => <tr key={a.id}><td><Link href={poster(a.entity_id)} className="font-medium text-link">{a.title}</Link></td><td><StatusBadge status={a.status === "rejected" ? "changes_requested" : a.status} /></td><td>{a.decider?.full_name || "—"}</td><td className="whitespace-nowrap">{dateTime(a.decided_at)}</td><td className="max-w-xs">{a.decision_note || "—"}</td></tr>)}</Table></Panel>}
      </div></>
  );
}
