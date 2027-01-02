"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Button, Field, Notice, Panel, TextField, type Tone } from "@/components/ui";
import type { Channel } from "@/lib/social";
import { Decision } from "../../poster_design/decision";
import { archivePost, recordDelivery, schedulePost, sendNow, submitPost } from "../actions";
import type { Pictures } from "../picture";
import { Editor, type Content } from "./editor";
export type Delivery = { channel: string; status: string; url: string | null; detail: string; auto: { label: string; tone: Tone; text: string; again: boolean } | null; practice: boolean };
type Props = {
  slug: string; post: { id: string; brand: string; status: string; version: string; at: string; when: string | null }; content: Content; channels: Channel[]; pictures: Pictures; image: { src: string; file: string | null; alt: string } | null; deliveries: Delivery[];
  canEdit: boolean; canDecide: boolean; canPublish: boolean; approval: { id: string; note: string; by: string; when: string } | null; feedback: { note: string; by: string } | null;
};
const settled: Record<string, { label: string; tone: Tone }> = { posted: { label: "Posted", tone: "good" }, skipped: { label: "Skipped", tone: "neutral" }, pending: { label: "To do", tone: "warn" } };
function Copy({ text, name }: { text: string; name: string }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  return <><Button size="sm" variant="secondary" aria-label={`Copy the ${name} caption`} onClick={() => navigator.clipboard.writeText(text).then(() => setDone("yes"), () => setDone("no"))}>{done === "yes" ? "Copied" : "Copy caption"}</Button>{done === "no" && <span role="alert" className="text-sm text-danger">Your browser blocked copying. Select the text instead.</span>}</>;
}
export function Post({ slug, post: p, content, channels, pictures, image, deliveries, canEdit, canDecide, canPublish, approval, feedback }: Props) {
  const [dirty, setDirty] = useState(false);
  // The editor keeps what you typed across its own saves, and starts again when someone else saves a newer version.
  const [open, setOpen] = useState<{ version: string; mount: number; own: string | null }>({ version: p.version, mount: 0, own: null });
  if (p.version !== open.version) { setOpen(p.version === open.own ? { ...open, version: p.version } : { version: p.version, mount: open.mount + 1, own: null }); if (p.version !== open.own) setDirty(false); }
  const version = open.own ?? p.version; // right after a save, the page still holds the version before it
  const onSaved = useCallback((version: string) => setOpen((o) => ({ ...o, own: version })), []);
  const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="post" value={p.id} /></>; const name = (k: string) => channels.find((c) => c.key === k)?.name ?? k;
  const started = deliveries.some((d) => d.status === "posted"); const closed = started || ["posted", "skipped", "archived"].includes(p.status); const editable = canEdit && !closed; const approved = p.status === "approved"; const shown = channels.filter((c) => c.key in content.captions);
  const words = (k: string) => <p className="rounded-lg bg-sunken px-4 py-3 text-sm break-words whitespace-pre-line">{content.captions[k] || "No caption"}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- private image
  const picture = image && <img src={image.src} alt={image.alt} className="max-h-72 max-w-full rounded-lg border" />;
  const editor = editable && <Editor key={open.mount} slug={slug} post={p.id} brand={p.brand} version={version} initial={content} channels={channels} pictures={pictures} onDirty={setDirty} onSaved={onSaved}
        warning={p.status === "approved" ? "This post is approved. Saving a change means it needs approval again." : p.status === "in_review" ? "This post is waiting for approval. Saving a change withdraws that request." : undefined} />;
  return (
    <div className="space-y-5">
      {feedback && p.status === "changes_requested" && <Notice tone="warn" title={`${feedback.by} asked for changes`}><p className="whitespace-pre-line">{feedback.note}</p></Notice>}
      {deliveries.length > 0 && <Panel title="Post it" description={deliveries.some((d) => d.auto && !d.practice) ? "Channels you connected go out by themselves. Post the others yourself, then mark them here." : "Copy each caption, post it from your own account, then mark it here."}>
        {image?.file && <div className="mb-5 flex flex-wrap items-end gap-4">{picture}<a href={image.file} download className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:border-muted">Download picture</a></div>}
        <ul className="divide-y">{channels.filter((c) => deliveries.some((d) => d.channel === c.key)).map((c) => { const d = deliveries.find((x) => x.channel === c.key)!; const s = d.auto ?? settled[d.status]!; return (
          <li key={c.key} aria-label={c.name} className="space-y-3 py-5 first:pt-0 last:pb-0"><div className="flex flex-wrap items-center justify-between gap-2"><h3>{c.name}</h3><Badge tone={s.tone}>{s.label}</Badge></div>{words(c.key)}{d.auto?.text && <p className="text-sm text-muted">{d.auto.text}</p>}{d.auto?.again && canPublish && <ActionForm action={sendNow} confirm={d.practice ? undefined : d.auto.label === "Please check" ? `Have you checked that it isn’t on ${c.name} already? This posts it again.` : `Post this on ${c.name} now? It goes out straight away.`}>{hidden}<input type="hidden" name="channel" value={c.key} /><Submit size="sm" variant="secondary">{d.practice ? "Practise posting now" : "Post it now"}<span className="sr-only"> on {c.name}</span></Submit></ActionForm>}
            {d.status === "pending" ? <div className="flex flex-wrap items-end gap-3"><Copy text={content.captions[c.key] ?? ""} name={c.name} />
              {canPublish && <ActionForm action={recordDelivery} className="flex flex-1 flex-wrap items-end gap-3">{hidden}<input type="hidden" name="channel" value={c.key} /><div className="min-w-52 flex-1"><TextField label="Link to the post (optional)" id={`url-${c.key}`} name="url" type="url" maxLength={500} placeholder="https://" /></div><Submit size="sm" name="status" value="posted">Mark as posted</Submit><Submit size="sm" variant="ghost" name="status" value="skipped">Skip</Submit></ActionForm>}</div>
              : <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="text-muted">{d.detail}</span>{d.url && <a href={d.url} target="_blank" rel="noreferrer noopener" className="font-semibold text-link">Open the post</a>}{canPublish && <ActionForm action={recordDelivery}>{hidden}<input type="hidden" name="channel" value={c.key} /><Submit size="sm" variant="ghost" name="status" value="pending" aria-label={`Undo for ${c.name}`}>Undo</Submit></ActionForm>}</div>}</li>); })}</ul>
        {!canPublish && <p className="mt-4 text-sm text-muted">Someone with permission to publish can mark these as posted.</p>}
      </Panel>}
      {!approved && editor}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Date">{editable && ["draft", "in_review", "changes_requested", "approved"].includes(p.status) ? <ActionForm key={p.at} action={schedulePost} className="space-y-3">{hidden}<TextField label="When to post it" name="at" type="datetime-local" defaultValue={p.at} hint="India time. Whoever sets this gets an email when it’s due, if the post is approved." /><div className="flex flex-wrap gap-2"><Submit size="sm">{p.at ? "Move it" : "Set the date"}</Submit>{p.at && <Submit size="sm" variant="ghost" name="clear" value="1">Remove the date</Submit>}</div></ActionForm> : <p className="text-sm">{p.when ?? "No date set."}</p>}</Panel>
        <Panel title="Approval">
          {approval ? <div className="space-y-4 text-sm"><p>Sent by {approval.by}, {approval.when}.</p>{approval.note && <blockquote className="rounded-lg bg-sunken px-4 py-3 whitespace-pre-line">{approval.note}</blockquote>}{canDecide ? <Decision slug={slug} approval={approval.id} kind="post" /> : <p className="text-muted">Waiting for someone who can approve.</p>}</div>
            : ["approved", "posted", "skipped"].includes(p.status) ? <p className="text-sm text-muted">Approved.{editable && " If you change the captions or the picture, it needs a new approval. Moving the date doesn’t."}</p>
            : editable ? <ActionForm action={submitPost} className="space-y-3">{hidden}<input type="hidden" name="version" value={version} /><Field label="Note for the approver (optional)" htmlFor="submit-note"><textarea id="submit-note" name="note" rows={2} maxLength={1000} className="field" /></Field><Submit size="sm" disabled={dirty}>Send for approval</Submit>{dirty && <p className="text-sm text-muted">Save your changes first.</p>}</ActionForm>
            : <p className="text-sm text-muted">Not sent for approval yet.</p>}
        </Panel>
      </div>
      {approved && editor && <details className="rounded-xl border bg-surface p-5"><summary className="font-semibold text-link">Change the captions or picture</summary><div className="mt-5">{editor}</div></details>}
      {!editable && !deliveries.length && <Panel title="Captions"><div className="space-y-4">{picture}{shown.map((c) => <div key={c.key}><h3 className="mb-2">{name(c.key)}</h3>{words(c.key)}</div>)}</div></Panel>}
      {canEdit && p.status !== "archived" && <div className="flex flex-wrap items-center gap-3 border-t pt-5">{editable && <Link href={`/app/${slug}/modules/social/${p.id}/rewrite`} className="text-sm font-semibold text-link">Edit the brief and write it again</Link>}<ActionForm action={archivePost} confirm="Archive this post? It leaves the calendar and can’t be edited." className="ml-auto">{hidden}<Submit size="sm" variant="danger">Archive</Submit></ActionForm></div>}
    </div>
  );
}
