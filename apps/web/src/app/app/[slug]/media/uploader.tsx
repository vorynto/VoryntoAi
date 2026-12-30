"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { smallEnough } from "@/components/image-input";
import { Button, Field, SelectField } from "@/components/ui";
import { ACCEPT, MAX_FILE, RIGHTS, typeOf } from "@/lib/media";
import { uploadAsset } from "../modules/poster_design/actions";
import { cancelUpload, finishUpload, startUpload } from "./actions";
type Row = { name: string; state: "waiting" | "sending" | "checking" | "done" | "failed"; part: number; note?: string };
const words = { waiting: "Waiting", sending: "Uploading", checking: "Checking", done: "Added", failed: "Not added" };
/** Sends a file to storage with its progress. fetch can't report how much has been sent. */
const send = (url: string, file: File, mime: string, progress: (part: number) => void) => new Promise<boolean>((done) => { const x = new XMLHttpRequest(); x.open("PUT", url); x.setRequestHeader("content-type", mime); x.upload.onprogress = (e) => { if (e.lengthComputable) progress(e.loaded / e.total); }; x.onload = () => done(x.status < 300); x.onerror = x.onabort = () => done(false); x.send(file); });
export function Uploader({ slug, brands, folders, brand, folder }: { slug: string; brands: { id: string; name: string }[]; folders: { id: string; name: string; brand_id: string }[]; brand: string; folder: string }) {
  const router = useRouter(); const input = useRef<HTMLInputElement>(null); const [to, setTo] = useState(brand || brands[0]!.id); const [inside, setInside] = useState(folder); const [rights, setRights] = useState(""); const [rows, setRows] = useState<Row[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const own = folders.filter((f) => f.brand_id === to);
  async function one(file: File, tell: (r: Partial<Row>) => void): Promise<string | null> {
    const t = typeOf(file.name); if (!t) return "We can’t store this kind of file.";
    if (t.kind === "photo") {
      const ready = await smallEnough(file).catch(() => null); if (!ready) return "This picture can’t be read, or is too large."; tell({ state: "sending", part: 0.5 });
      const d = new FormData(); for (const [k, v] of Object.entries({ slug, brand: to, kind: "photo", folder: inside, rights })) d.set(k, v); d.set("file", ready); return (await uploadAsset(undefined, d))?.error ?? null;
    }
    if (file.size > MAX_FILE) return "Choose a file under 50 MB."; const s = await startUpload(slug, { brand: to, folder: inside, rights, name: file.name, bytes: file.size }); if ("error" in s) return s.error;
    tell({ state: "sending" }); if (!(await send(s.url, file, s.mime, (part) => tell({ part })))) { await cancelUpload(slug, s.asset); return "The upload stopped. Check your connection and try again."; }
    tell({ state: "checking", part: 1 }); const f = await finishUpload(slug, s.asset); return "error" in f ? f.error : null;
  }
  async function start() {
    const files = [...(input.current?.files ?? [])]; if (!files.length) return setError("Choose one or more files first."); if (files.length > 30) return setError("Choose up to 30 files at a time."); if (!rights) return setError("Say what gives you the right to use these files.");
    setError(""); setBusy(true); setRows(files.map((f) => ({ name: f.name, state: "waiting", part: 0 })));
    for (const [n, f] of files.entries()) { const tell = (r: Partial<Row>) => setRows((all) => all.map((x, i) => (i === n ? { ...x, ...r } : x))); tell({ state: "sending" }); let note: string | null; try { note = await one(f, tell); } catch { note = "Something went wrong. Try again."; } tell(note ? { state: "failed", note } : { state: "done", part: 1 }); }
    setBusy(false); if (input.current) input.current.value = ""; router.refresh();
  }
  return (
    <div className="space-y-4">
      {brands.length > 1 && <SelectField label="Brand" name="to" options={brands.map((b) => ({ value: b.id, label: b.name }))} value={to} disabled={busy} onChange={(e) => { setTo(e.target.value); setInside(""); }} />}
      {own.length > 0 && <SelectField label="Folder" name="inside" placeholder="No folder" options={own.map((f) => ({ value: f.id, label: f.name }))} value={inside} disabled={busy} onChange={(e) => setInside(e.target.value)} />}
      <SelectField label="Right to use" name="rights" placeholder="Choose" options={Object.entries(RIGHTS).map(([value, label]) => ({ value, label }))} value={rights} disabled={busy} onChange={(e) => setRights(e.target.value)} />
      <Field label="Files" hint="Photos up to 8 MB. Videos, sounds and PDFs up to 50 MB each." htmlFor="files"><input ref={input} id="files" type="file" multiple accept={ACCEPT} disabled={busy} aria-describedby="files-hint" className="file-field" /></Field>
      <Button onClick={() => void start()} disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button>{error && <p role="alert" className="text-sm text-danger">{error}</p>}{busy && <p className="text-sm text-muted">Keep this page open until the files are added.</p>}
      {rows.length > 0 && <ul aria-label="Uploads" aria-live="polite" className="divide-y text-sm">{rows.map((r, i) => <li key={i} className="py-2"><span className="flex justify-between gap-3"><span className="min-w-0 truncate font-medium">{r.name}</span><span className={r.state === "failed" ? "text-danger" : "text-muted"}>{words[r.state]}{r.state === "sending" && r.part > 0 && r.part < 1 && ` ${Math.round(r.part * 100)}%`}</span></span>{r.note && <span className="block text-danger">{r.note}</span>}</li>)}</ul>}
    </div>
  );
}
