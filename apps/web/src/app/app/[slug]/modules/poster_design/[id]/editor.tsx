"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, cx, Notice } from "@/components/ui";
import { buildPalette, documentSchema, resolve, type Color, type ImageLayer, type Layer, type PosterDocument, type ShapeLayer, type TextLayer } from "@vorynto/poster/model";
import { savePoster } from "../actions";
import { add, bounds, duplicate, items, members, move, patchItem, patchLayer, remove, reorder, resize, snap, type Handle } from "./edit";

/* Unsaved work is kept in this browser only. Saving every few seconds on the server would fill the history and withdraw approvals. */
const draftKey = (design: string) => `vorynto-poster:${design}`; const DRAFT_DAYS = 14;
function readDraft(design: string, width: number, height: number): PosterDocument | null {
  try { const d = JSON.parse(localStorage.getItem(draftKey(design)) ?? "null") as { at: number; document: unknown } | null; if (!d || Date.now() - d.at > DRAFT_DAYS * 864e5) return null; const r = documentSchema.safeParse(d.document); return r.success && r.data.width === width && r.data.height === height ? r.data : null; } catch { return null; }
}
const dropDraft = (design: string) => { try { localStorage.removeItem(draftKey(design)); } catch {} };
export type Photo = { id: string; name: string; width: number; height: number };
type Issue = { layer: string; name: string; message: string };
type Drag = { id: string; handle: Handle | null; startX: number; startY: number; dx: number; dy: number; guideX: number | null; guideY: number | null };
const swatches: [Color, string][] = [["primary", "Main colour"], ["accent", "Second colour"], ["ink", "Dark"], ["paper", "Light"], ["#ffffff", "White"], ["onPrimary", "Text on main colour"], ["onAccent", "Text on second colour"]];

function ColorPicker({ label, value, doc, onChange }: { label: string; value: Color; doc: PosterDocument; onChange: (c: Color) => void }) {
  return (
    <fieldset><legend className="mb-1.5 text-sm font-medium">{label}</legend><div className="flex flex-wrap items-center gap-1.5">
      {swatches.map(([c, name]) => <button key={c} type="button" title={name} aria-label={name} aria-pressed={value === c} onClick={() => onChange(c)} className={cx("size-7 rounded-full border", value === c && "outline-2 outline-offset-2 outline-brand")} style={{ background: resolve(c, doc.palette) }} />)}
      <input type="color" aria-label={`${label}, custom`} value={resolve(value, doc.palette)} onChange={(e) => onChange(e.target.value)} className="h-7 w-10 rounded border" />
    </div></fieldset>
  );
}
const Slider = ({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) => (
  <label className="block text-sm font-medium">{label}<input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 block w-full accent-(--brand)" /></label>
);
const Choice = <T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) => (
  <label className="block text-sm font-medium">{label}<select value={value} onChange={(e) => onChange(options.find((o) => String(o[0]) === e.target.value)![0])} className="field mt-1.5">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
);

export function Editor({ slug, design, version, initial, photos, readOnly, reviewing, onDirty, onSaved }: {
  slug: string; design: string; version: string; initial: PosterDocument; photos: Photo[]; readOnly: boolean; reviewing: boolean; onDirty: (dirty: boolean) => void; onSaved: (version: string) => void;
}) {
  // `saved` is the document last stored; anything else on screen is unsaved work.
  const [h, setH] = useState<{ past: PosterDocument[]; now: PosterDocument; future: PosterDocument[]; tag: string }>({ past: [], now: initial, future: [], tag: "" });
  const [saved, setSaved] = useState(initial); const [current, setCurrent] = useState(version); const [selected, select] = useState<string | null>(null);
  const [view, setView] = useState<{ svg: string; issues: Issue[]; of: PosterDocument | null }>({ svg: "", issues: [], of: null }); const [message, setMessage] = useState<{ tone: "info" | "danger"; text: string } | null>(null);
  const [saving, setSaving] = useState(false); const [drag, setDrag] = useState<Drag | null>(null); const stage = useRef<HTMLDivElement>(null); const art = useRef<HTMLDivElement>(null);
  const doc = h.now; const dirty = doc !== saved; const list = items(doc); const item = list.find((i) => i.id === selected);

  /** Edits with the same tag, such as typing in one field, undo as one step. */
  const change = useCallback((next: PosterDocument, tag = "") => { setMessage(null); setH((s) => (next === s.now ? s : { past: tag && tag === s.tag ? s.past : [...s.past.slice(-79), s.now], now: next, future: [], tag })); }, []);
  const undo = useCallback(() => setH((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, future: [s.now, ...s.future], tag: "" } : s)), []);
  const redo = useCallback(() => setH((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0]!, future: s.future.slice(1), tag: "" } : s)), []);
  const [draft, setDraft] = useState<PosterDocument | null>(null);
  useEffect(() => { if (readOnly) return; const d = readDraft(design, initial.width, initial.height); if (!d) return; if (JSON.stringify(d) === JSON.stringify(initial)) dropDraft(design); else setDraft(d); // eslint-disable-line react-hooks/set-state-in-effect -- storage can only be read in the browser
  }, [design, initial, readOnly]);
  useEffect(() => { if (!dirty || readOnly) return; const t = setTimeout(() => { try { localStorage.setItem(draftKey(design), JSON.stringify({ at: Date.now(), document: doc })); } catch {} }, 800); return () => clearTimeout(t); }, [dirty, doc, design, readOnly]);
  const edited = h.past.length + h.future.length > 0; useEffect(() => { if (edited && !dirty) dropDraft(design); }, [edited, dirty, design]);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => { if (!dirty) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [dirty]);

  // The server draws the poster with the same code that makes the final file, so what you see is what you get.
  useEffect(() => {
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/designs/render", { method: "POST", signal: stop.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ design, document: doc }) });
        if (!r.ok) throw new Error(String(r.status));
        setView({ ...((await r.json()) as { svg: string; issues: Issue[] }), of: doc });
      } catch { if (!stop.signal.aborted) setMessage({ tone: "danger", text: "We couldn’t update the preview. Check your connection, then make any change to try again." }); }
    }, 180);
    return () => { clearTimeout(t); stop.abort(); };
  }, [doc, design]);

  const save = useCallback(async () => {
    setSaving(true); setMessage(null);
    try { const r = await savePoster(slug, design, current, doc); if ("error" in r) setMessage({ tone: "danger", text: r.error }); else { setCurrent(r.version); setSaved(doc); dropDraft(design); setDraft(null); setMessage({ tone: "info", text: "Saved." }); onSaved(r.version); } }
    catch { setMessage({ tone: "danger", text: "We couldn’t save. Check your connection and try again." }); }
    setSaving(false);
  }, [slug, design, current, doc, onSaved]);

  const scale = () => (stage.current ? doc.width / stage.current.getBoundingClientRect().width : 1);
  const start = (e: React.PointerEvent, id: string, handle: Handle | null) => {
    if (e.button) return; select(id); if (readOnly) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, handle, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, guideX: null, guideY: null });
  };
  const track = (e: React.PointerEvent) => {
    if (!drag) return; const k = scale(); let dx = (e.clientX - drag.startX) * k, dy = (e.clientY - drag.startY) * k; let guideX: number | null = null, guideY: number | null = null;
    if (!drag.handle) {
      if (!e.altKey) { const b = bounds(members(doc, drag.id)); const s = snap(doc, { ...b, x: b.x + dx, y: b.y + dy }, 7 * k); dx += s.dx; dy += s.dy; guideX = s.guideX; guideY = s.guideY; }
      for (const l of members(doc, drag.id)) art.current?.querySelector(`[data-layer="${l.id}"]`)?.setAttribute("transform", `translate(${dx} ${dy})`);
    }
    setDrag({ ...drag, dx, dy, guideX, guideY });
  };
  const finish = () => {
    if (!drag) return; setDrag(null); if (Math.abs(drag.dx) + Math.abs(drag.dy) < scale() * 2) return;
    change(drag.handle ? resize(doc, drag.id, drag.handle, drag.dx, drag.dy) : move(doc, drag.id, drag.dx, drag.dy));
  };
  const act = (kind: "duplicate" | "remove") => { if (!selected) return; if (kind === "remove") { change(remove(doc, selected)); select(null); } else { const r = duplicate(doc, selected); change(r.d); select(r.id); } };
  const onKey = (e: React.KeyboardEvent) => {
    const typing = e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== "range") || e.target instanceof HTMLSelectElement; const mod = e.metaKey || e.ctrlKey; const key = e.key.toLowerCase();
    if (mod && key === "s") { e.preventDefault(); if (dirty && !saving && !readOnly) void save(); return; }
    if (typing || readOnly) return;
    if (mod && key === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && key === "y") { e.preventDefault(); redo(); return; }
    if (!selected || !(e.target instanceof HTMLElement) || !stage.current?.contains(e.target)) return;
    if (mod && key === "d") { e.preventDefault(); act("duplicate"); return; }
    const by = Math.min(doc.width, doc.height) * (e.shiftKey ? 0.02 : 0.003); const d = { arrowleft: [-by, 0], arrowright: [by, 0], arrowup: [0, -by], arrowdown: [0, by] }[key];
    if (d) { e.preventDefault(); change(move(doc, selected, d[0]!, d[1]!), `nudge:${selected}`); } else if (key === "delete" || key === "backspace") { e.preventDefault(); act("remove"); } else if (key === "escape") select(null);
  };

  const pct = (b: { x: number; y: number; w: number; h: number }) => ({ left: `${(b.x / doc.width) * 100}%`, top: `${(b.y / doc.height) * 100}%`, width: `${(b.w / doc.width) * 100}%`, height: `${(b.h / doc.height) * 100}%` });
  const edge = (v: number) => `${Math.min(1, Math.max(0, v)) * 100}%`;
  const shown = (id: string) => { if (drag?.id !== id) return bounds(members(doc, id)); return bounds(members(drag.handle ? resize(doc, id, drag.handle, drag.dx, drag.dy) : move(doc, id, drag.dx, drag.dy), id)); };
  const parts = selected ? members(doc, selected) : []; const main = parts.find((l) => l.id === selected); const fill = parts.find((l): l is ShapeLayer => l.type === "shape" && l.id !== selected);
  const set = <T extends Layer>(p: Partial<T>, tag: string) => main && change(patchLayer<T>(doc, main.id, p), `${main.id}:${tag}`);
  const theme = (k: "primary" | "accent" | "paper" | "ink", v: string) => { const p = { ...doc.palette, [k]: v }; const on = buildPalette(p.primary, p.accent); change({ ...doc, palette: { ...p, onPrimary: on.onPrimary, onAccent: on.onAccent } }, `theme:${k}`); };
  const unit = Math.min(doc.width, doc.height); const tall = doc.height > doc.width * 1.2;

  return (
    <div onKeyDown={onKey} className="grid gap-5 xl:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        {!readOnly && <div role="toolbar" aria-label="Editing" className="mb-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={undo} disabled={!h.past.length}>Undo</Button><Button size="sm" variant="secondary" onClick={redo} disabled={!h.future.length}>Redo</Button>
          <span className="mx-1 h-5 border-l" />
          <Button size="sm" variant="ghost" onClick={() => { const r = add(doc, { type: "text" }); change(r.d); select(r.id); }}>Add text</Button><Button size="sm" variant="ghost" onClick={() => { const r = add(doc, { type: "shape" }); change(r.d); select(r.id); }}>Add shape</Button>
          <span className="ml-auto flex items-center gap-3">{dirty && <Badge tone="warn">Not saved</Badge>}<Button size="sm" onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button></span>
        </div>}
        {draft && !dirty && <div className="mb-3"><Notice title="You have changes that weren’t saved">They were kept on this device the last time you worked on this poster.<span className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => { change(draft); setDraft(null); }}>Bring them back</Button><Button size="sm" variant="secondary" onClick={() => { dropDraft(design); setDraft(null); }}>Discard them</Button></span></Notice></div>}
        {reviewing && !readOnly && dirty && <div className="mb-3"><Notice tone="warn">This poster is waiting for approval. Saving a change withdraws that request.</Notice></div>}
        {message && <div className="mb-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
        <div className="grid place-items-center rounded-xl border bg-sunken p-4 sm:p-6" onPointerDown={() => select(null)}>
          <div ref={stage} className="relative touch-none select-none shadow-lg" style={{ aspectRatio: `${doc.width}/${doc.height}`, width: "100%", maxWidth: `min(100%, calc(74dvh * ${doc.width / doc.height}))` }}>
            {/* Drawn by our own renderer from a validated document. Text arrives as outlines, never as markup. */}
            <div ref={art} role="img" aria-label="Poster preview" className="absolute inset-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: view.svg }} />
            {!view.svg && <p className="absolute inset-0 grid place-items-center text-sm text-muted">Drawing…</p>}
            {/* Shapes may run past the edge. Clipping keeps their hit areas off the controls around the poster. */}
            <div className="absolute inset-0 overflow-hidden">{list.filter((i) => !i.hidden).map((i) => (
              <button key={i.id} type="button" aria-label={`Select ${i.name}`} aria-pressed={selected === i.id} onPointerDown={(e) => { if (i.decoration && selected !== i.id) { select(i.id); e.stopPropagation(); return; } start(e, i.id, null); }} onPointerMove={track} onPointerUp={finish} onPointerCancel={() => setDrag(null)} onFocus={() => select(i.id)}
                className={cx("absolute outline-offset-1", !i.decoration && "hover:outline hover:outline-brand/60", selected === i.id ? "outline-2! outline-brand!" : "outline-none", !readOnly && selected === i.id && "cursor-move")} style={pct(shown(i.id))} />))}</div>
            {item && !item.hidden && !readOnly && (["e", "s", "se"] as const).map((k) => { const b = shown(item.id); return (
              <span key={k} aria-hidden="true" onPointerDown={(e) => start(e, item.id, k)} onPointerMove={track} onPointerUp={finish} onPointerCancel={() => setDrag(null)} className={cx("absolute z-10 size-3.5 -translate-1/2 rounded-full border-2 border-brand bg-white", k === "se" ? "cursor-nwse-resize" : k === "e" ? "cursor-ew-resize" : "cursor-ns-resize")}
                style={{ left: edge((b.x + (k === "s" ? b.w / 2 : b.w)) / doc.width), top: edge((b.y + (k === "e" ? b.h / 2 : b.h)) / doc.height) }} />); })}
            {drag?.guideX != null && <span className="pointer-events-none absolute inset-y-0 w-px bg-brand" style={{ left: `${(drag.guideX / doc.width) * 100}%` }} />}
            {drag?.guideY != null && <span className="pointer-events-none absolute inset-x-0 h-px bg-brand" style={{ top: `${(drag.guideY / doc.height) * 100}%` }} />}
          </div>
        </div>
        <section aria-label="Checks" aria-live="polite" className="mt-3 text-sm">{view.of && (view.issues.length ? <><p className="font-semibold">Worth fixing</p><ul className="mt-1 space-y-1">{view.issues.map((i, n) => <li key={n}><button type="button" className="text-left text-link underline" onClick={() => select(items(doc).find((x) => members(doc, x.id).some((l) => l.id === i.layer))?.id ?? null)}>{i.name}</button>: {i.message}</li>)}</ul></> : <p className="text-muted">Checks passed: all text fits, is readable and doesn’t overlap.</p>)}</section>
      </div>

      <div className={cx("space-y-5", tall && "xl:max-w-80")}>
        {!readOnly && <section aria-label="Properties" className="space-y-4 rounded-xl border bg-surface p-4">
          <h2 className="text-base">{item?.name ?? "Poster colours"}</h2>
          {!main && <><div className="grid grid-cols-2 gap-3 text-sm font-medium">{([["primary", "Main"], ["accent", "Second"], ["ink", "Dark"], ["paper", "Light"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="color" value={doc.palette[k]} onChange={(e) => theme(k, e.target.value)} className="h-8 w-11 rounded border" />{l}</label>)}</div><ColorPicker label="Background" value={doc.background} doc={doc} onChange={(c) => change({ ...doc, background: c }, "background")} /><p className="text-sm text-muted">Select something on the poster to edit it.</p></>}
          {main?.type === "text" && <>
            <label className="block text-sm font-medium">Text<textarea rows={3} maxLength={600} value={main.text} onChange={(e) => set<TextLayer>({ text: e.target.value }, "text")} className="field mt-1.5" /></label>
            <div className="grid grid-cols-2 gap-3"><Choice label="Font" value={main.font} options={[["sans", "Poppins"], ["serif", "Playfair"], ["display", "Anton"]]} onChange={(v) => set<TextLayer>({ font: v }, "font")} /><Choice label="Weight" value={main.weight} options={[[400, "Regular"], [500, "Medium"], [700, "Bold"], [800, "Extra bold"]]} onChange={(v) => set<TextLayer>({ weight: v }, "weight")} /></div>
            <Slider label="Size" min={Math.round(unit * 0.012)} max={Math.max(Math.round(unit * 0.25), Math.ceil(main.size))} value={main.size} onChange={(v) => set<TextLayer>({ size: v, h: Math.max(main.h, v * main.lineHeight) }, "size")} />
            <Choice label="Alignment" value={main.align} options={[["left", "Left"], ["center", "Centre"], ["right", "Right"]]} onChange={(v) => set<TextLayer>({ align: v }, "align")} />
            <ColorPicker label="Text colour" value={main.color} doc={doc} onChange={(c) => set<TextLayer>({ color: c }, "color")} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={main.caps ?? false} onChange={(e) => set<TextLayer>({ caps: e.target.checked }, "caps")} className="size-4" />All capitals</label>
          </>}
          {fill && <ColorPicker label="Background shape" value={fill.fill} doc={doc} onChange={(c) => change(patchLayer<ShapeLayer>(doc, fill.id, { fill: c }), `${fill.id}:fill`)} />}
          {main?.type === "shape" && <><ColorPicker label="Colour" value={main.fill} doc={doc} onChange={(c) => set<ShapeLayer>({ fill: c }, "fill")} />{main.shape === "rect" && <Slider label="Rounded corners" min={0} max={Math.round(Math.min(main.w, main.h) / 2)} value={Math.min(main.radius ?? 0, Math.min(main.w, main.h) / 2)} onChange={(v) => set<ShapeLayer>({ radius: v }, "radius")} />}</>}
          {main?.type === "image" && main.fit === "cover" && <Choice label="Keep in view" value={main.anchor ?? "center"} options={[["center", "Middle"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]]} onChange={(v) => set<ImageLayer>({ anchor: v }, "anchor")} />}
          {main && main.type !== "text" && <Slider label="Opacity" min={0} max={1} step={0.05} value={main.opacity ?? 1} onChange={(v) => change(patchItem(doc, main.id, { opacity: v }), `${main.id}:opacity`)} />}
          {main && <div className="flex flex-wrap gap-1.5 border-t pt-3"><Button size="sm" variant="secondary" onClick={() => change(reorder(doc, main.id, 1))}>Forward</Button><Button size="sm" variant="secondary" onClick={() => change(reorder(doc, main.id, -1))}>Back</Button><Button size="sm" variant="secondary" onClick={() => act("duplicate")}>Duplicate</Button><Button size="sm" variant="danger" onClick={() => act("remove")}>Delete</Button></div>}
        </section>}
        {!readOnly && photos.length > 0 && <details className="rounded-xl border bg-surface p-4"><summary className="text-sm font-semibold">{main?.type === "image" && main.fit === "cover" ? "Swap photo" : "Add a photo"}</summary><div className="mt-3 grid max-h-52 grid-cols-4 gap-2 overflow-y-auto">
          {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
          {photos.map((p) => <button key={p.id} type="button" aria-label={p.name} className="aspect-square overflow-hidden rounded border hover:border-brand" onClick={() => { if (main?.type === "image" && main.fit === "cover") set<ImageLayer>({ assetId: p.id }, "asset"); else { const r = add(doc, { type: "image", asset: p }); change(r.d); select(r.id); } }}><img src={`/api/assets/${p.id}`} alt="" loading="lazy" className="size-full object-cover" /></button>)}</div></details>}
        <section aria-label="Layers" className="rounded-xl border bg-surface p-4"><h2 className="mb-2 text-base">Layers</h2><ul className="max-h-72 overflow-y-auto">{[...list].reverse().map((i) => (
          <li key={i.id} className={cx("flex items-center rounded-lg", selected === i.id && "bg-tint")}><button type="button" aria-pressed={selected === i.id} onClick={() => select(i.id)} className={cx("min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-sm", i.hidden && "text-muted line-through")}>{i.name}</button>
            {!readOnly && <button type="button" onClick={() => change(patchItem(doc, i.id, { hidden: !i.hidden }))} className="px-2.5 py-1.5 text-xs font-semibold text-link" aria-label={`${i.hidden ? "Show" : "Hide"} ${i.name}`}>{i.hidden ? "Show" : "Hide"}</button>}</li>))}</ul></section>
      </div>
    </div>
  );
}
