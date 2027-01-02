import { randomUUID } from "node:crypto";
import Link from "next/link";
import { VIDEO_SHAPES, type VideoShape } from "@vorynto/poster/video";
import { ActionForm, Submit } from "@/components/form";
import { Progress } from "@/components/progress";
import { Badge, Empty, Field, Notice, PageHeader, Panel, SelectField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { dateTime } from "@/lib/format";
import { rightsNote, size } from "@/lib/media";
import { clock, videoFailure, videoNote, videoState } from "@/lib/video";
import { aiStatus } from "../../poster_design/brief";
import { Decision } from "../../poster_design/decision";
import { archiveVideo, cancelVideoWork, copyVideo, rewriteScript, submitVideo } from "../actions";
import { getMedia, getVideo } from "../data";
import { Editor } from "./editor";
export const metadata = { title: "Video" };
const makers: Record<string, string> = { rules: "No AI model was available, so these are your own words. No AI credit was used.", local: "Vorynto’s own AI model wrote this script.", anthropic: "Claude wrote this script.", openai: "OpenAI wrote this script." };
export default async function VideoPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const { w, v, document, base } = await getVideo(slug, id); const edit = w.can("video.edit") && v.status !== "archived", state = videoState(v.status), ai = await aiStatus(w), hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="video" value={id} /></>;
  const header = <><Link href={base} className="text-sm font-semibold text-link">{w.feature("module.video_studio")!.name}</Link><div className="mt-2"><PageHeader title={v.name} description={`${v.brands?.name}, ${VIDEO_SHAPES[v.shape as VideoShape].name.split(",")[0]!.toLowerCase()}`} action={<Badge tone={state.tone}>{state.label}</Badge>} /></div></>; const offline = (what: string) => `The service that ${what} isn’t running at the moment. Your work is saved and will start when it’s back. If it can’t start within 12 hours, it’s cancelled and not counted.`;
  if (v.status === "writing") return <>{header}<Progress url={`/api/videos/${id}/status`} title="Writing the script" workerOnline={ai.worker_online} offline={offline("writes scripts")} cancel={edit ? { action: cancelVideoWork, fields: { slug, video: id } } : undefined} /></>;
  const [renders, approvals, media] = await Promise.all([
    w.db.from("video_renders").select("id, revision, status, failure, notes, seconds, bytes, created_at, finished_at, profiles(full_name)").eq("video_id", id).order("created_at", { ascending: false }).limit(15),
    w.db.from("approvals").select("id, status, note, decision_note, requested_at, requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)").eq("entity_type", "video").eq("entity_id", id).order("requested_at", { ascending: false }).limit(5), getMedia(w, v.brand_id)]);
  const wrong = renders.error ?? approvals.error; if (wrong) throw new Error(wrong.message);
  const all = renders.data!, latest = all[0], making = latest?.status === "making", made = all.find((r) => r.status === "ready"), current = made?.revision === v.revision, pending = approvals.data!.find((a) => a.status === "pending"), rejected = v.status === "changes_requested" ? approvals.data!.find((a) => a.status === "rejected") : undefined, today = indiaDay(new Date());
  const first = !v.counted; const watch = made && <video key={made.id} src={`/api/videos/${id}/file/${made.id}`} poster={`/api/videos/${id}/file/${made.id}?cover=1`} controls playsInline preload="none" aria-label={v.name} className="mx-auto max-h-[70dvh] max-w-full rounded-lg bg-black" />;
  return (
    <div data-wide>{header}
      <div className="mb-5 space-y-3 empty:hidden">
        {v.failure && <Notice tone={v.failure === "cancelled" ? "info" : "danger"} title={v.failure === "cancelled" ? undefined : "We couldn’t write the script"}>{videoFailure(v.failure)} It doesn’t use an AI credit, and your own words are below.</Notice>}
        {rejected && <Notice tone="warn" title={`${rejected.decider?.full_name || "Your approver"} asked for changes`}>{rejected.decision_note}</Notice>}
        {makers[v.made_with] && ["draft", "changes_requested"].includes(v.status) && !made && <Notice>{makers[v.made_with]} Read it before you make the video.</Notice>}
        {latest?.status === "failed" && <Notice tone="danger" title="The video couldn’t be made">{videoFailure(latest.failure ?? "")} Nothing was used from your plan.</Notice>}
        {v.status === "archived" && <Notice>This video is archived and its finished file is gone. Make a copy to use its scenes again.</Notice>}
      </div>
      {edit && <Editor slug={slug} video={id} revision={v.revision} name={v.name} shape={v.shape as VideoShape} initial={document} media={media.map((m) => ({ id: m.id, kind: m.kind, name: m.name, warn: rightsNote(m.rights, m.rights_until, today)?.late ? "Right to use has ended" : "" }))} brand={{ id: v.brand_id, name: v.brands?.name ?? "" }} approved={["approved", "in_review"].includes(v.status)}
        make={{ busy: making, current: Boolean(current), first }} />}
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div id="finished" className="scroll-mt-24"><Panel title="The finished video" description={made ? `Made ${dateTime(made.finished_at)}, ${clock(Number(made.seconds))} long, ${size(made.bytes)}.` : undefined}>
          {making && <div className="mb-5"><Progress url={`/api/videos/${id}/status`} title="Making the video" workerOnline={ai.worker_online} takes="This usually takes a few minutes. You can leave this page and come back." offline={offline("makes videos")} cancel={edit ? { action: cancelVideoWork, fields: { slug, video: id } } : undefined} /></div>}
          {watch ? <div className="space-y-3">{!current && <Notice tone="warn">You’ve changed the scenes since this was made. Make it again to see them.</Notice>}{watch}{made.notes.map((n) => { const t = videoNote(n); return t && <Notice key={n} tone="warn">{t}</Notice>; })}</div> : !making && <Empty title="Not made yet">{edit ? "When the scenes look right, choose Make the video." : "It appears here once it’s made."}</Empty>}
        </Panel></div>
        <div className="grid gap-5">
          <Panel title="Approval">{pending ? <div className="space-y-4 text-sm"><p>Sent by {pending.requester?.full_name || "a teammate"}, {dateTime(pending.requested_at)}.</p>{pending.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 whitespace-pre-line">{pending.note}</blockquote>}{w.can("approvals.decide") ? <Decision slug={slug} approval={pending.id} kind="video" /> : <p className="text-muted">Waiting for someone who can approve.</p>}</div>
            : v.status === "approved" ? <p className="text-sm text-muted">This video is approved. If you change it, it has to be made and approved again.</p>
            : edit && made && current ? <ActionForm action={submitVideo} className="space-y-3">{hidden}<input type="hidden" name="render" value={made.id} /><Field label="Note for the approver (optional)" htmlFor="submit-note"><textarea id="submit-note" name="note" rows={2} maxLength={1000} className="field" /></Field><Submit size="sm">Send for approval</Submit></ActionForm>
            : <p className="text-sm text-muted">Make the video first. The approver watches the exact file you’ll download.</p>}</Panel>
          <Panel title="Download">{v.status === "approved" && made ? <><div className="flex flex-wrap gap-2"><a href={`/api/videos/${id}/download/video`} className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:border-muted">Video (MP4)</a>{document.scenes.some((s) => s.say) && <a href={`/api/videos/${id}/download/subtitles`} className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:border-muted">Subtitles (SRT)</a>}</div><p className="mt-3 text-sm text-muted">Post it yourself on Instagram, YouTube, Facebook or WhatsApp. Vorynto AI doesn’t post videos for you yet.</p></> : <p className="text-sm text-muted">You can download it once it’s approved.</p>}</Panel>
          {all.length > 0 && <Panel title="History"><ul className="max-h-64 divide-y overflow-y-auto text-sm">{all.map((r) => <li key={r.id} className="py-2"><span className="block font-medium">{r.status === "ready" ? `Made, ${clock(Number(r.seconds))}` : r.status === "making" ? "Being made" : r.status === "removed" ? "Replaced by a newer one" : r.status === "cancelled" ? "Cancelled" : "Couldn’t be made"}</span><span className="block text-muted">{dateTime(r.created_at)}{r.profiles?.full_name && `, ${r.profiles.full_name}`}</span></li>)}</ul></Panel>}
          {w.can("video.edit") && <Panel title="More"><div className="space-y-5"><ActionForm action={copyVideo} className="space-y-3">{hidden}<input type="hidden" name="key" value={randomUUID()} /><SelectField label="Make a copy in another size" name="shape" id="copy-shape" defaultValue={v.shape} options={Object.entries(VIDEO_SHAPES).map(([value, s]) => ({ value, label: s.name }))} /><Submit size="sm" variant="secondary">Make a copy</Submit></ActionForm>
            {edit && ai.ai_ready && <ActionForm action={rewriteScript} confirm="Write a new script? It replaces the scenes you have now." className="border-t pt-5">{hidden}<input type="hidden" name="revision" value={v.revision} /><Submit size="sm" variant="secondary" disabled={making}>Write a new script with AI</Submit><p className="mt-2 text-sm text-muted">Uses one AI credit, and your first description.</p></ActionForm>}
            {edit && <ActionForm action={archiveVideo} confirm="Archive this video? Its finished file is deleted, which frees up storage. The scenes are kept." className="border-t pt-5">{hidden}<Submit size="sm" variant="danger" disabled={making}>Archive</Submit></ActionForm>}</div></Panel>}
        </div>
      </div>
    </div>
  );
}
