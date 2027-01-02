import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { Progress } from "@/components/progress";
import { Badge, ButtonLink, Notice, PageHeader } from "@/components/ui";
import { toIndia } from "@/lib/calendar";
import { dateTime } from "@/lib/format";
import { HELD } from "@/lib/autopilot";
import { getWorkspace } from "@/lib/session";
import { autoState, postState } from "@/lib/social";
import { UUID } from "@/lib/studio";
import { aiStatus } from "../../poster_design/brief";
import { cancelPost } from "../actions";
import { getChannels, getPictures } from "../data";
import { Post } from "./post";
const PILOT: Record<string, string> = { approved: "Approved by autopilot", asked: "Written by autopilot", held: "Autopilot left this one to you" };
export const metadata = { title: "Post" };
const reasons: Record<string, string> = { subscription_inactive: "Your subscription stopped including this module before the captions were written.", timed_out: "It waited too long to start.", cancelled: "You cancelled it." };
const makers: Record<string, string> = { rules: "No AI model was available, so these captions use your own words.", local: "Our own AI model wrote these captions.", anthropic: "Claude wrote these captions.", openai: "OpenAI wrote these captions." };
export default async function PostPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id) || !w.feature("module.social")?.has_access) notFound();
  const { data: p } = await w.db.from("social_posts").select("*, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!p) notFound();
  const base = `/app/${slug}/modules/social`; const edit = w.can("social.edit"); const state = postState(p); const month = p.scheduled_at ? `?month=${toIndia(p.scheduled_at).slice(0, 7)}` : "";
  const header = <><Link href={base + month} className="text-sm font-semibold text-link">Calendar</Link><div className="mt-2"><PageHeader title={p.title} description={`${p.brands?.name}${p.scheduled_at ? `, ${dateTime(p.scheduled_at)}` : ""}`} action={<Badge tone={state.tone}>{state.label}</Badge>} /></div></>;
  if (p.status === "generating") return <>{header}<Progress url={`/api/posts/${id}/status`} title="Writing your captions" workerOnline={(await aiStatus(w)).worker_online} cancel={edit ? { action: cancelPost, fields: { slug, post: id } } : undefined} /></>;
  const failure = p.failure && <Notice tone={p.failure === "cancelled" ? "info" : "danger"} title={p.failure === "cancelled" ? "Cancelled" : "We couldn’t write the captions"}>{reasons[p.failure] ?? "Something went wrong on our side."} It doesn’t use an AI credit.</Notice>;
  if (!p.current_version_id) return <>{header}<div className="space-y-5">{failure}{edit && p.status !== "archived" && <ButtonLink href={`${base}/${id}/rewrite`}>Edit the brief and try again</ButtonLink>}</div></>;
  const [{ data: v }, channels, pictures, { data: deliveries }, { data: approvals }, { data: accounts }] = await Promise.all([
    w.db.from("social_post_versions").select("captions, made_with, design_id, design_version_id, asset_id").eq("id", p.current_version_id).single(), getChannels(w), getPictures(w, p.brand_id),
    w.db.from("social_deliveries").select("channel, status, method, state, send_at, error, url, settled_at, profiles(full_name)").eq("post_id", id),
    w.db.from("approvals").select("id, status, note, decision_note, sent_by_autopilot, requested_at, requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)").eq("entity_id", id).order("requested_at", { ascending: false }).limit(5),
    w.db.from("social_accounts").select("channel, kind, is_on, on_since").eq("brand_id", p.brand_id),
  ]);
  if (!v) throw new Error("Post content could not be read"); const mine = pictures.get(p.brand_id) ?? { posters: [], photos: [] }; const approved = ["approved", "posted"].includes(p.status);
  // Keep the picture in use on the list, even when it has fallen off the end of it.
  if (v.design_id && !mine.posters.some((x) => x.id === v.design_id)) mine.posters.unshift({ id: v.design_id, name: "Current poster", version: v.design_version_id! }); if (v.asset_id && !mine.photos.some((x) => x.id === v.asset_id)) mine.photos.unshift({ id: v.asset_id, name: "Current photo" });
  const pending = approvals?.find((a) => a.status === "pending"); const rejected = approvals?.find((a) => a.status === "rejected");
  return (
    <>{header}{deliveries?.some((d) => d.state === "sending" || (d.status === "pending" && d.send_at)) && <AutoRefresh />}<div className="mb-5 space-y-3 empty:hidden">{failure}{p.autopilot && p.status !== "posted" && PILOT[p.autopilot] && <Notice tone={p.autopilot === "held" ? "warn" : "info"} title={PILOT[p.autopilot]}>{p.autopilot === "held" ? HELD[p.autopilot_why ?? ""] : p.autopilot === "approved" && edit ? "Changing it takes the approval away, and the post is yours from then on." : null}</Notice>}{makers[v.made_with] && !approved && <Notice>{makers[v.made_with]} Read them before you send them for approval.</Notice>}</div>
      <Post slug={slug} post={{ id, brand: p.brand_id, status: p.status, version: p.current_version_id, at: p.scheduled_at ? toIndia(p.scheduled_at) : "", when: p.scheduled_at ? dateTime(p.scheduled_at) : null }} channels={channels} pictures={mine}
        content={{ title: p.title, captions: v.captions as Record<string, string>, picture: { design: v.design_id, asset: v.asset_id } }}
        image={v.design_version_id ? { src: `/api/designs/preview/${v.design_version_id}?size=large`, file: approved ? `/api/posts/${id}/picture` : null, alt: "The poster for this post" } : v.asset_id ? { src: `/api/assets/${v.asset_id}`, file: approved ? `/api/posts/${id}/picture` : null, alt: "The photo for this post" } : null}
        deliveries={(deliveries ?? []).map((d) => ({ channel: d.channel, status: d.status, url: d.url, auto: autoState(d, p, accounts?.find((a) => a.channel === d.channel)), practice: accounts?.find((a) => a.channel === d.channel)?.kind === "practice", detail: d.method === "auto" && d.settled_at ? `Went out by itself, ${dateTime(d.settled_at)}` : d.settled_at ? `${d.status === "posted" ? "Marked as posted" : "Skipped"} by ${d.profiles?.full_name || "a teammate"}, ${dateTime(d.settled_at)}` : "" }))}
        canEdit={edit} canDecide={w.can("approvals.decide")} canPublish={w.can("social.publish")} approval={pending ? { id: pending.id, note: pending.note, by: pending.sent_by_autopilot ? "autopilot" : pending.requester?.full_name || "a teammate", when: dateTime(pending.requested_at) } : null} feedback={rejected ? { note: rejected.decision_note, by: rejected.decider?.full_name || "Your approver" } : null} />
    </>
  );
}
