import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "@vorynto/poster/model";
import { Progress } from "@/components/progress";
import { ButtonLink, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { parseDocument, UUID } from "@/lib/studio";
import { cancelPoster } from "../actions";
import { aiStatus } from "../brief";
import { Studio } from "./studio";
export const metadata = { title: "Poster" };
const reasons: Record<string, string> = {
  subscription_inactive: "Your subscription stopped including posters before this one was made.", timed_out: "It waited too long to start.", asset_unavailable: "We couldn’t open the logo or photo. Upload it again, then retry.",
  cancelled: "You cancelled it.",
};
const makers: Record<string, string> = { rules: "They use your own words, because no AI model was available.", local: "Vorynto’s own AI model wrote the headline and supporting text.", anthropic: "Claude wrote the headline and supporting text.", openai: "OpenAI wrote the headline and supporting text." };
export default async function Poster({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: d } = await w.db.from("designs").select("*, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!d) notFound();
  const base = `/app/${slug}/modules/poster_design`; const edit = w.can("creative.edit");
  const header = <><Link href={base} className="text-sm font-semibold text-link">All posters</Link><div className="mt-2"><PageHeader title={d.name} description={`${d.brands?.name}, ${format(d.format)?.name}`} action={<StatusBadge status={d.status} />} /></div></>;
  if (d.status === "generating") return <>{header}<Progress url={`/api/designs/${id}/status`} title="Making your designs" workerOnline={(await aiStatus(w)).worker_online} cancel={edit ? { action: cancelPoster, fields: { slug, design: id } } : undefined} /></>;
  const failure = d.failure && <Notice tone={d.failure === "cancelled" ? "info" : "danger"} title={d.failure === "cancelled" ? "Cancelled" : "We couldn’t make the new designs"}>{reasons[d.failure] ?? "Something went wrong on our side."} It doesn’t count towards your posters.</Notice>;
  if (!d.current_version_id || d.status === "archived") return (<>{header}<div className="space-y-5">{d.status === "archived" ? <Notice>This poster is archived.</Notice> : failure}
    {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
    {d.current_version_id ? <img src={`/api/designs/preview/${d.current_version_id}?size=large`} alt={`Poster: ${d.name}`} className="max-h-[70dvh] rounded-lg border" /> : edit && d.status !== "archived" && <ButtonLink href={`${base}/${id}/brief`}>Edit the brief and try again</ButtonLink>}</div></>);
  const root = d.size_of ?? id;
  const [{ data: current }, { data: versions }, { data: photos }, { data: approvals }, { data: family }] = await Promise.all([
    w.db.from("design_versions").select("document").eq("id", d.current_version_id).single(),
    w.db.from("design_versions").select("id, number, name, made_with, batch_id, created_at, profiles!design_versions_created_by_fkey(full_name)").eq("design_id", id).order("number", { ascending: false }),
    w.db.from("brand_assets").select("id, name, width, height").eq("tenant_id", w.tenant.id).eq("brand_id", d.brand_id).eq("kind", "photo").order("created_at", { ascending: false }).limit(60),
    w.db.from("approvals").select("id, status, note, decision_note, requested_at, requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)").eq("entity_id", id).order("requested_at", { ascending: false }).limit(5),
    w.db.from("designs").select("id, format, status, current_version_id, size_of, size_version_id").eq("tenant_id", w.tenant.id).or(`id.eq.${root},size_of.eq.${root}`).neq("status", "archived").order("created_at"),
  ]);
  const doc = parseDocument(current?.document); if (!doc.success || !versions) throw new Error("Poster document could not be read");
  const batch = versions.find((v) => v.batch_id)?.batch_id; const options = versions.filter((v) => v.batch_id === batch).reverse(); const pending = approvals?.find((a) => a.status === "pending"); const rejected = approvals?.find((a) => a.status === "rejected");
  const first = family?.find((x) => x.id === root); // missing once the original is archived
  return (
    <>{header}{failure && <div className="mb-5">{failure}</div>}
      <Studio slug={slug} design={{ id, status: d.status, current: d.current_version_id, approved: d.approved_version_id }} document={doc.data} photos={(photos ?? []).map((a) => ({ ...a, width: a.width!, height: a.height! }))} words={makers[options[0]?.made_with ?? ""] ?? ""}
        options={options.map((v) => ({ id: v.id, label: v.name, detail: "" }))}
        history={versions.map((v) => ({ id: v.id, label: `${v.name || "Edited"}${v.id === d.approved_version_id ? " (approved)" : ""}`, detail: `Version ${v.number}, ${v.batch_id ? "" : `${v.profiles?.full_name || "a teammate"}, `}${dateTime(v.created_at)}` }))}
        format={d.format} original={!d.size_of} canMake={edit && Boolean(first) && Boolean(w.feature("module.poster_design")?.has_access)}
        family={first ? [first, ...family!.filter((x) => x.id !== root)].map((x) => ({ id: x.id, format: x.format, status: x.status, version: x.current_version_id, behind: x.id !== root && x.size_version_id !== first.current_version_id })) : []}
        postHref={d.approved_version_id && w.can("social.edit") && w.feature("module.social")?.has_access ? `/app/${slug}/modules/social/new?poster=${id}` : null} canEdit={edit} canDecide={w.can("approvals.decide")} approval={pending ? { id: pending.id, note: pending.note, by: pending.requester?.full_name || "a teammate", when: dateTime(pending.requested_at) } : null} feedback={rejected ? { note: rejected.decision_note, by: rejected.decider?.full_name || "Your approver" } : null} />
    </>
  );
}
