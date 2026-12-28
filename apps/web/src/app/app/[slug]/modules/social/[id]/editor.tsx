"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, cx, Field, Notice, TextField } from "@/components/ui";
import { captionWarning, type Channel } from "@/lib/social";
import { savePost } from "../actions";
import { PicturePicker, type Picture, type Pictures } from "../picture";
export type Content = { title: string; captions: Record<string, string>; picture: Picture };
/** Words and picture for every channel, saved together as one version. */
export function Editor({ slug, post, brand, version, initial, channels, pictures, warning, onDirty, onSaved }: { slug: string; post: string; brand: string; version: string; initial: Content; channels: Channel[]; pictures: Pictures; warning?: string; onDirty: (d: boolean) => void; onSaved: (version: string) => void }) {
  const router = useRouter(); const [c, set] = useState(initial); const [dirty, setDirty] = useState(false); const [message, setMessage] = useState<{ error?: string; ok?: string }>({}); const [saving, start] = useTransition();
  const change = (next: Partial<Content>) => { set({ ...c, ...next }); setMessage({}); if (!dirty) { setDirty(true); onDirty(true); } };
  const on = channels.filter((x) => x.key in c.captions); const hasPicture = Boolean(c.picture.design || c.picture.asset);
  const toggle = (k: string) => { const rest = { ...c.captions }; if (k in rest) delete rest[k]; else rest[k] = initial.captions[k] ?? Object.values(c.captions)[0] ?? ""; change({ captions: rest }); };
  const save = () => start(async () => {
    const r = await savePost(slug, post, version, { title: c.title, captions: c.captions, ...c.picture }); if ("error" in r) return setMessage({ error: r.error });
    setDirty(false); onDirty(false); setMessage({ ok: "Saved." }); onSaved(r.version); router.refresh();
  });
  return (
    <div className="grid items-start gap-5 md:grid-cols-[1fr_17rem]">
      <section aria-label="Captions" className="space-y-5 rounded-xl border bg-surface p-5">
        <TextField label="Post name" name="post-title" value={c.title} maxLength={160} onChange={(e) => change({ title: e.target.value })} />
        <fieldset><legend className="text-sm font-medium">Channels</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{channels.map((x) => <label key={x.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={x.key in c.captions} disabled={on.length === 1 && x.key in c.captions} onChange={() => toggle(x.key)} className="size-4" />{x.name}</label>)}</div></fieldset>
        {on.map((x) => { const text = c.captions[x.key]!; const warn = captionWarning(x, text) ?? (x.needs_media && !hasPicture ? `${x.name} needs a picture. Choose one.` : null);
          return <Field key={x.key} label={x.name} htmlFor={`caption-${x.key}`} hint={<span className="flex flex-wrap justify-between gap-2"><span className={cx(warn && "font-medium text-warn")}>{warn}</span><span className="tabular-nums">{text.length} characters</span></span>}><textarea id={`caption-${x.key}`} rows={x.key === "x" || x.key === "whatsapp" ? 5 : 9} maxLength={5000} value={text} onChange={(e) => change({ captions: { ...c.captions, [x.key]: e.target.value } })} aria-describedby={`caption-${x.key}-hint`} className="field" /></Field>; })}
        {warning && dirty && <Notice tone="warn">{warning}</Notice>}
        <div className="flex flex-wrap items-center gap-3"><Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button><span role="status" className="text-sm text-muted">{dirty ? "Not saved" : message.ok}</span></div>
        {message.error && <Notice tone="danger">{message.error}</Notice>}
      </section>
      <section aria-label="Picture" className="rounded-xl border bg-surface p-5"><h2 className="mb-3 text-lg">Picture</h2><PicturePicker options={pictures} value={c.picture} onChange={(picture) => change({ picture })} />{!pictures.posters.length && !pictures.photos.length && <p className="mt-3 text-sm text-muted">There’s nothing to choose from yet. <Link href={`/app/${slug}/modules/poster_design`} className="text-link underline">Get a poster approved</Link> or <Link href={`/app/${slug}/brands/${brand}`} className="text-link underline">add a photo</Link>.</p>}</section>
    </div>
  );
}
