"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { END_SECONDS, JOINS, LOOKS, MOVES, VIDEO_LIMITS, VIDEO_SHAPES, videoProblems, videoSeconds, type Scene, type Video, type VideoShape } from "@vorynto/poster/video";
import { Button, cx, Field, Notice, Panel, SelectField, TextField } from "@/components/ui";
import { clock, voiceNote } from "@/lib/video";
import { Uploader } from "../../../media/uploader";
import { makeVideo, saveScenes } from "../actions";
export type EditorMedia = { id: string; kind: "photo" | "video" | "audio"; name: string; warn: string };
type Work = { name: string; shape: VideoShape; document: Video };
type Props = { slug: string; video: string; revision: string; name: string; shape: VideoShape; initial: Video; media: EditorMedia[]; brand: { id: string; name: string }; approved: boolean; make: { busy: boolean; current: boolean; first: boolean } };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const seconds = Array.from({ length: (VIDEO_LIMITS.sceneMax - VIDEO_LIMITS.sceneMin) * 2 + 1 }, (_, i) => VIDEO_LIMITS.sceneMin + i / 2).map((s) => ({ value: String(s), label: `${s} seconds` }));

export function Editor({ slug, video, revision, name, shape, initial, media, brand, approved, make }: Props) {
  const router = useRouter(); const [work, setWork] = useState<Work>({ name, shape, document: initial }), [saved, setSaved] = useState({ revision, work: JSON.stringify({ name, shape, document: initial }) }), [n, setN] = useState(0), [busy, setBusy] = useState<"" | "save" | "make">(""), [error, setError] = useState(""), [done, setDone] = useState("");
  // Saving here brings back our own revision. Any other one means the video was changed elsewhere, so start from that.
  const [seen, setSeen] = useState(revision); if (revision !== seen) { setSeen(revision); if (revision !== saved.revision) { const w = { name, shape, document: initial }; setWork(w); setSaved({ revision, work: JSON.stringify(w) }); setN(0); setError(""); } }
  const d = work.document, scene = d.scenes[n], dirty = JSON.stringify(work) !== saved.work, total = videoSeconds(d), problems = videoProblems(d), locked = busy !== "";
  const set = (part: Partial<Video>) => { setDone(""); setWork((w) => ({ ...w, document: { ...w.document, ...part } })); }; const change = (part: Partial<Scene>) => set({ scenes: d.scenes.map((s, i) => (i === n ? { ...s, ...part } : s)) });
  const move = (by: number) => { const list = [...d.scenes], [s] = list.splice(n, 1); list.splice(n + by, 0, s!); set({ scenes: list }); setN(n + by); };
  const add = () => { const at = Math.min(n + 1, d.scenes.length); const s: Scene = { id: `s${crypto.randomUUID().slice(0, 8)}`, media: null, start: 0, sound: false, seconds: 4, heading: "", text: "", say: "", look: "lower", move: "in" }; set({ scenes: [...d.scenes.slice(0, at), s, ...d.scenes.slice(at)] }); setN(at); };
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);

  async function save(): Promise<string | null> {
    if (!dirty) return saved.revision; const sent = work, r = await saveScenes(slug, video, saved.revision, sent).catch(() => ({ error: "We couldn’t save. Check your connection and try again." })); if ("error" in r) { setError(r.error); return null; }
    setSaved({ revision: r.revision, work: JSON.stringify(sent) }); return r.revision;
  }
  async function go(what: "save" | "make") {
    if (what === "make" && approved && dirty && !window.confirm("Save your changes and make it again? It will need a new approval.")) return; setBusy(what); setError(""); setDone(""); const rev = await save();
    if (rev && what === "make") { const f = new FormData(); f.set("slug", slug); f.set("video", video); f.set("revision", rev); const r = await makeVideo(undefined, f).catch(() => ({ error: "Something went wrong. Try again." })); if (r?.error) setError(r.error); } else if (rev) setDone("Saved."); setBusy("");
    if (rev) router.refresh();
  }
  const kind = (id: string | null) => media.find((m) => m.id === id)?.kind, clip = scene && kind(scene.media) === "video"; const sounds = media.filter((m) => m.kind === "audio").map((m) => ({ value: m.id, label: m.warn ? `${m.name} (${m.warn.toLowerCase()})` : m.name }));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-4 lg:sticky lg:top-24"><Preview video={video} shape={work.shape} document={d} n={n} clip={clip ? { id: scene!.media!, start: scene!.start } : null} />
        <div><p className="mb-2 flex justify-between text-sm"><span className="font-semibold">Scenes</span><span className={total > VIDEO_LIMITS.seconds ? "font-semibold text-danger" : "text-muted"}>{clock(total)} of {clock(VIDEO_LIMITS.seconds)}</span></p>
          <ol className="flex gap-2 overflow-x-auto pb-2">{d.scenes.map((s, i) => <li key={s.id} className="shrink-0"><button type="button" onClick={() => setN(i)} aria-current={n === i ? "true" : undefined} aria-label={`Scene ${i + 1}`} className={cx("block w-24 overflow-hidden rounded-lg border text-left text-xs", n === i ? "outline-2 -outline-offset-2 outline-brand" : "hover:border-muted")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
            <span className="grid h-14 place-items-center bg-sunken text-muted">{kind(s.media) === "photo" ? <img src={`/api/assets/${s.media}?small=1`} alt="" className="h-14 w-24 object-cover" /> : kind(s.media) === "video" ? "Clip" : "Colour"}</span><span className="block truncate px-2 pt-1 font-medium">{i + 1}. {s.heading || s.text || "No words"}</span><span className="block px-2 pb-1 text-muted">{s.seconds} s</span></button></li>)}
            {d.end && <li className="shrink-0"><button type="button" onClick={() => setN(d.scenes.length)} aria-current={!scene ? "true" : undefined} className={cx("block w-24 overflow-hidden rounded-lg border text-left text-xs", !scene ? "outline-2 -outline-offset-2 outline-brand" : "hover:border-muted")}><span className="grid h-14 place-items-center bg-sunken text-muted">Contact</span><span className="block px-2 pt-1 font-medium">Closing card</span><span className="block px-2 pb-1 text-muted">{END_SECONDS} s</span></button></li>}</ol>
          <Button size="sm" variant="secondary" onClick={add} disabled={d.scenes.length >= VIDEO_LIMITS.scenes}>Add a scene</Button></div></div>

      <div className="space-y-5">
        {scene ? <Panel title={`Scene ${n + 1}`} action={<div className="flex gap-1"><Button size="sm" variant="ghost" disabled={n === 0} onClick={() => move(-1)}>Earlier</Button><Button size="sm" variant="ghost" disabled={n === d.scenes.length - 1} onClick={() => move(1)}>Later</Button><Button size="sm" variant="ghost" disabled={d.scenes.length === 1} onClick={() => { set({ scenes: d.scenes.filter((_, i) => i !== n) }); setN(Math.max(0, n - 1)); }}>Remove</Button></div>}>
          <div className="space-y-4"><TextField label="Heading" name="heading" maxLength={VIDEO_LIMITS.heading} value={scene.heading} onChange={(e) => change({ heading: e.target.value })} /><Field label="Smaller words" htmlFor="text"><textarea id="text" rows={2} maxLength={VIDEO_LIMITS.text} value={scene.text} onChange={(e) => change({ text: e.target.value })} className="field" /></Field>
            <Field label="What is said" hint="For your voice recording and the subtitles." htmlFor="say"><textarea id="say" rows={2} maxLength={VIDEO_LIMITS.say} value={scene.say} onChange={(e) => change({ say: e.target.value })} aria-describedby="say-hint" className="field" /></Field>
            <div className="grid gap-4 sm:grid-cols-3"><SelectField label="Length" name="seconds" value={String(scene.seconds)} onChange={(e) => change({ seconds: Number(e.target.value) })} options={seconds} /><SelectField label="Words" name="look" value={scene.look} onChange={(e) => change({ look: e.target.value as Scene["look"] })} options={options(LOOKS)} />{!clip && <SelectField label="Movement" name="move" value={scene.move} onChange={(e) => change({ move: e.target.value as Scene["move"] })} options={options(MOVES)} />}
              {clip && <TextField label="Start the clip at" name="start" type="number" min={0} max={3600} step={0.5} value={scene.start} hint="Seconds" onChange={(e) => change({ start: Math.min(3600, Math.max(0, Number(e.target.value) || 0)) })} />}</div>
            {clip && <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={scene.sound} onChange={(e) => change({ sound: e.target.checked })} className="size-4" />Keep the clip’s own sound</label>}
            <Pick media={media.filter((m) => m.kind !== "audio")} value={scene.media} onPick={(m) => change({ media: m, start: 0, sound: false })} /></div></Panel>
          : d.end && <Panel title="Closing card" description="Shown at the end, exactly as you type it."><div className="grid gap-4 sm:grid-cols-2">{([["cta", "What to do next", 40], ["phone", "Phone or WhatsApp", 40], ["website", "Website", 80], ["place", "Address", 120]] as const).map(([k, label, max]) => <TextField key={k} label={label} name={k} maxLength={max} value={d.end![k]} onChange={(e) => set({ end: { ...d.end!, [k]: e.target.value } })} />)}</div></Panel>}
        <Panel title="The whole video"><div className="space-y-4"><TextField label="Name" name="video-name" maxLength={120} value={work.name} onChange={(e) => { setDone(""); setWork({ ...work, name: e.target.value }); }} />
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Size" name="video-shape" value={work.shape} onChange={(e) => { setDone(""); setWork({ ...work, shape: e.target.value as VideoShape }); }} options={Object.entries(VIDEO_SHAPES).map(([value, s]) => ({ value, label: s.name }))} /><SelectField label="Between scenes" name="join" value={d.join} onChange={(e) => set({ join: e.target.value as Video["join"] })} options={options(JOINS)} />
            <SelectField label="Music" name="music" placeholder="No music" value={d.music ?? ""} onChange={(e) => set({ music: e.target.value || null })} options={sounds} /><SelectField label="Voice recording" name="voice" placeholder="No voice" value={d.voice ?? ""} onChange={(e) => set({ voice: e.target.value || null })} options={sounds} /></div>
          {d.music && <Field label={`Music volume, ${d.level}%`} htmlFor="level"><input id="level" type="range" min={0} max={100} step={5} value={d.level} onChange={(e) => set({ level: Number(e.target.value) })} className="w-full" /></Field>}
          {[d.music, d.voice].filter((x): x is string => Boolean(x)).map((x, i) => <Listen key={`${i}${x}`} id={x} name={media.find((m) => m.id === x)?.name ?? "Sound"} against={x === d.voice ? total : null} />)}
          {([["logo", "Show the logo in every scene", d.logo], ["subtitles", "Show what is said as subtitles", d.subtitles]] as const).map(([k, label, on]) => <label key={k} className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={on} onChange={(e) => set({ [k]: e.target.checked })} className="size-4" />{label}</label>)}
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={Boolean(d.end)} onChange={(e) => { set({ end: e.target.checked ? { cta: "", phone: "", website: "", place: "" } : null }); if (!e.target.checked && !scene) setN(0); }} className="size-4" />End with a closing card</label>
          <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-semibold text-link">Add pictures, clips or sound</summary><div className="mt-4"><Uploader slug={slug} brands={[brand]} folders={[]} brand={brand.id} folder="" /></div></details></div></Panel>
        <section aria-label="Save and make" className="space-y-3 rounded-xl border bg-surface p-5">
          {error && <Notice tone="danger">{error}</Notice>}{problems.length > 0 && <Notice tone="warn">{problems.join(" ")}</Notice>}{approved && <p className="text-sm text-muted">Saving a change takes away the approval, or stops the one you’re waiting for.</p>}
          <div className="flex flex-wrap items-center gap-3"><Button onClick={() => void go("make")} disabled={locked || make.busy || problems.length > 0 || (make.current && !dirty)}>{busy === "make" ? "Starting…" : "Make the video"}</Button><Button variant="secondary" onClick={() => void go("save")} disabled={locked || !dirty}>{busy === "save" ? "Saving…" : "Save changes"}</Button><span role="status" className="text-sm text-muted">{done || (dirty ? "Not saved yet" : "")}</span></div>
          <p className="text-sm text-muted">{make.busy ? <>It’s being made. <a href="#finished" className="text-link underline">See how it’s going</a></> : make.current && !dirty ? "This version has been made. Change something to make it again." : make.first ? "Making it uses one video and one rendering minute from your plan. Changing it afterwards is free, and making it again uses a rendering minute." : "Making it again uses one rendering minute."}</p></section>
      </div>
    </div>
  );
}

/** One scene, drawn by the same code that makes the video. */
function Preview({ video, shape, document: d, n, clip }: { video: string; shape: VideoShape; document: Video; n: number; clip: { id: string; start: number } | null }) {
  const [svg, setSvg] = useState(""), [wrong, setWrong] = useState(false), film = useRef<HTMLVideoElement>(null); const s = VIDEO_SHAPES[shape], body = JSON.stringify({ video, shape, scene: n, document: d }), start = clip?.start ?? 0, clipId = clip?.id;
  useEffect(() => { const stop = new AbortController(); const t = setTimeout(async () => { try { const r = await fetch("/api/videos/scene", { method: "POST", body, headers: { "content-type": "application/json" }, signal: stop.signal }); if (!r.ok) throw new Error(); const x = (await r.json()) as { svg: string }; setSvg(x.svg); setWrong(false); } catch { if (!stop.signal.aborted) setWrong(true); } }, 200); return () => { clearTimeout(t); stop.abort(); }; }, [body]);
  useEffect(() => { const f = film.current; if (f && f.readyState > 0) f.currentTime = start; }, [start, clipId]);
  return <div className="rounded-xl border bg-sunken p-3"><div className="relative mx-auto max-w-full overflow-hidden rounded-lg bg-black" style={{ aspectRatio: `${s.width} / ${s.height}`, width: `min(100%, calc(62dvh * ${s.width / s.height}))` }}>
    {clip && <video ref={film} key={clip.id} src={`/api/assets/${clip.id}`} muted playsInline preload="metadata" onLoadedMetadata={(e) => { e.currentTarget.currentTime = start; }} className="absolute inset-0 size-full object-cover" />}
    <div role="img" aria-label="Scene preview" className="absolute inset-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} /></div>{wrong && <p role="alert" className="mt-2 text-center text-sm text-danger">The preview couldn’t be drawn. Check your connection.</p>}</div>;
}
function Pick({ media, value, onPick }: { media: EditorMedia[]; value: string | null; onPick: (id: string | null) => void }) {
  return <fieldset><legend className="text-sm font-medium">Behind the words</legend><div className="mt-2 -mx-1 grid max-h-64 grid-cols-4 gap-2 overflow-y-auto p-1 sm:grid-cols-6"><button type="button" aria-pressed={!value} onClick={() => onPick(null)} className={cx("grid aspect-square place-items-center rounded-lg border p-1 text-center text-xs", !value && "outline-2 outline-brand")}>Brand colour</button>
    {media.map((m) => <button key={m.id} type="button" aria-pressed={value === m.id} aria-label={`Use ${m.name}`} title={m.warn || m.name} onClick={() => onPick(m.id)} className={cx("relative grid aspect-square place-items-center overflow-hidden rounded-lg border text-xs", value === m.id && "outline-2 outline-brand")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
      {m.kind === "photo" ? <img src={`/api/assets/${m.id}?small=1`} alt="" loading="lazy" className="size-full object-cover" /> : <span className="line-clamp-3 p-1 text-center break-all text-muted">Clip: {m.name}</span>}{m.warn && <span className="absolute inset-x-0 bottom-0 bg-danger-tint px-1 text-[0.65rem] text-danger">Rights ended</span>}</button>)}</div></fieldset>;
}
/** A chosen sound, and whether a recording is longer than the video. */
function Listen({ id, name, against }: { id: string; name: string; against: number | null }) {
  const [long, setLong] = useState(0); const note = against !== null && long ? voiceNote(long, against) : null;
  return <div><p className="mb-1 truncate text-sm">{name}</p><audio src={`/api/assets/${id}`} controls preload="metadata" aria-label={name} onLoadedMetadata={(e) => setLong(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} className="w-full" />{note && <p className="mt-1 text-sm text-warn">{note}</p>}</div>;
}
