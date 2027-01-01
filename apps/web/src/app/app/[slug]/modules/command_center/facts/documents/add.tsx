"use client";
import { useRef, useState } from "react";
import { Button, Field, SelectField } from "@/components/ui";
import { DOCUMENTS, MAX_DOCUMENT } from "@/lib/documents";
import { RIGHTS, typeOf } from "@/lib/media";
import { sendFile } from "@/lib/send-file";
import { cancelUpload, finishUpload, startUpload } from "../../../../media/actions";
import { read } from "./actions";
/** Stores the file in the media library, then asks for it to be read. */
export function AddDocument({ slug, brands }: { slug: string; brands: { id: string; name: string }[] }) {
  const input = useRef<HTMLInputElement>(null); const [brand, setBrand] = useState(brands[0]!.id), [rights, setRights] = useState(""), [busy, setBusy] = useState(""), [error, setError] = useState("");
  async function go(file: File): Promise<string | undefined> {
    if (typeOf(file.name)?.kind !== "document") return "Choose a PDF, DOCX, XLSX, CSV or TXT file. Save older Word and Excel files again in the new format."; if (file.size > MAX_DOCUMENT) return "Choose a file under 20 MB.";
    setBusy("Uploading…"); const s = await startUpload(slug, { brand, folder: "", rights, name: file.name, bytes: file.size }); if ("error" in s) return s.error;
    if (!(await sendFile(file, s.to, (p) => setBusy(`Uploading ${Math.round(p * 100)}%`)))) { await cancelUpload(slug, s.asset); return "The upload stopped. Check your connection and try again."; }
    setBusy("Checking…"); const f = await finishUpload(slug, s.asset); if ("error" in f) return f.error;
    const d = new FormData(); d.set("slug", slug); d.set("asset", s.asset); return (await read(undefined, d))?.error; // opens the document when it works
  }
  async function start() {
    const file = input.current?.files?.[0]; if (!file) return setError("Choose a file first."); if (!rights) return setError("Say what gives you the right to use this file.");
    setError(""); let problem: string | undefined; try { problem = await go(file); } catch { problem = "Something went wrong. Try again."; } if (problem) { setError(problem); setBusy(""); }
  }
  return (
    <div className="space-y-4">
      {brands.length > 1 && <SelectField label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} value={brand} disabled={Boolean(busy)} onChange={(e) => setBrand(e.target.value)} />}
      <Field label="Document" hint="PDF, Word, Excel, CSV or text, up to 20 MB." htmlFor="document"><input ref={input} id="document" type="file" accept={DOCUMENTS} disabled={Boolean(busy)} aria-describedby="document-hint" className="file-field" /></Field>
      <SelectField label="Right to use" name="rights" placeholder="Choose" options={Object.entries(RIGHTS).map(([value, label]) => ({ value, label }))} value={rights} disabled={Boolean(busy)} onChange={(e) => setRights(e.target.value)} />
      <Button onClick={() => void start()} disabled={Boolean(busy)}>{busy || "Upload and read"}</Button>{error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
