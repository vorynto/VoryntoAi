"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Notice, Panel, SelectField, Table } from "@/components/ui";
import { CONSENT, FIELDS, guessColumns, type LeadField, parseCsv, sourceOptions } from "@/lib/leads";
import { importLeads } from "../actions";
const MAX = 5000, BATCH = 500;
type File = { name: string; header: string[]; rows: string[][] };
type Done = { added: number; existing: number; skipped: { row: number; reason: string }[]; stopped?: string };
export function ImportForm({ slug, brands, sharing }: { slug: string; brands: { id: string; name: string }[]; sharing: number }) {
  const [file, setFile] = useState<File | null>(null); const [map, setMap] = useState<(LeadField | "")[]>([]); const [error, setError] = useState(""); const [progress, setProgress] = useState<number | null>(null); const [done, setDone] = useState<Done | null>(null);
  const [brand, setBrand] = useState(brands[0]!.id); const [source, setSource] = useState("other"); const [consent, setConsent] = useState("unknown"); const [share, setShare] = useState(false);
  async function read(f?: globalThis.File) {
    setDone(null); setError(""); setFile(null); if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return setError("That’s an Excel file. In Excel, choose Save As and pick CSV, then upload that.");
    const [header, ...rows] = parseCsv(await f.text());
    if (!header || !rows.length) return setError("That file has no rows under its heading row."); if (rows.length > MAX) return setError("Import up to 5,000 rows at a time. Split the file and try again.");
    setFile({ name: f.name, header, rows }); setMap(guessColumns(header));
  }
  const ready = map.includes("name") && (map.includes("phone") || map.includes("email")); const twice = Object.keys(FIELDS).find((k) => map.filter((m) => m === k).length > 1) as LeadField | undefined;
  async function run() {
    if (!file) return; const total: Done = { added: 0, existing: 0, skipped: [] }; setError("");
    for (let i = 0; i < file.rows.length; i += BATCH) {
      setProgress(i); const rows = file.rows.slice(i, i + BATCH).map((r) => Object.fromEntries(map.flatMap((k, c) => (k ? [[k, r[c] ?? ""]] : []))));
      const r = await importLeads(slug, { brand, source, consent, share, rows }).catch(() => ({ error: "The connection dropped. Import the same file again: people already added are skipped." }));
      if ("error" in r) { total.stopped = r.error; break; }
      total.added += r.added; total.existing += r.existing; total.skipped.push(...r.skipped.map((s) => ({ ...s, row: s.row + i + 1 }))); // + 1 for the heading row
    }
    setProgress(null); setDone(total); setFile(null);
  }
  return (
    <div className="grid gap-5">
      {done && <Notice tone={done.stopped ? "warn" : "info"} title={`${done.added} ${done.added === 1 ? "lead" : "leads"} added`}><p>{done.existing > 0 && `${done.existing} were already open leads, so they were left as they are. `}{done.skipped.length > 0 && `${done.skipped.length} rows were skipped.`}</p>{done.stopped && <p className="mt-1 font-semibold">Stopped early: {done.stopped}</p>}{done.skipped.length > 0 && <details className="mt-2"><summary className="font-semibold">See skipped rows</summary><ul className="mt-2 max-h-60 overflow-y-auto">{done.skipped.map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}</ul></details>}<p className="mt-2"><Link href={`/app/${slug}/modules/crm?view=list`} className="font-semibold underline">See your leads</Link></p></Notice>}
      <Panel title="1. Choose a file" description="A CSV file with a heading row. Each person needs a name, and a phone number or email."><label htmlFor="csv" className="mb-1.5 block text-sm font-medium">CSV file</label><input key={done ? "again" : "first"} id="csv" type="file" accept=".csv,text/csv,.txt" className="file-field" disabled={progress !== null} onChange={(e) => void read(e.target.files?.[0])} />{error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}</Panel>
      {file && <>
        <Panel title="2. Match the columns" description={`${file.rows.length} rows in ${file.name}. Check our guesses.`}>
          <Table head={["Column in your file", "First row", "Goes to"]}>{file.header.map((h, i) => <tr key={i}><td className="font-medium">{h || `Column ${i + 1}`}</td><td className="max-w-48 truncate text-muted">{file.rows[0]![i]}</td><td><select aria-label={`Where ${h || `column ${i + 1}`} goes`} className="field min-w-40" value={map[i]} onChange={(e) => setMap(map.map((m, j) => (j === i ? (e.target.value as LeadField | "") : m)))}><option value="">Leave out</option>{Object.entries(FIELDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td></tr>)}</Table>
        </Panel>
        <Panel title="3. Add them"><div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3"><SelectField label="Brand" name="brand" value={brand} onChange={(e) => setBrand(e.target.value)} options={brands.map((b) => ({ value: b.id, label: b.name }))} /><SelectField label="Came from" name="source" value={source} onChange={(e) => setSource(e.target.value)} options={sourceOptions()} /><SelectField label="Consent" name="consent" value={consent} onChange={(e) => setConsent(e.target.value)} options={Object.entries(CONSENT).map(([value, label]) => ({ value, label }))} /></div>
          {sharing > 0 ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="size-4" />Share them out between the {sharing} {sharing === 1 ? "person" : "people"} taking turns</label> : <p className="text-sm text-muted">They’ll have no owner. To share them out, choose who takes turns in Setup first.</p>}
          <p className="text-sm text-muted">Each new person counts as one lead in your plan. People who are already open leads don’t.</p>
          {!ready && <p className="text-sm font-semibold text-warn">Match a name column, and a phone or email column.</p>}{twice && <p className="text-sm font-semibold text-warn">Two columns go to {FIELDS[twice]}. Choose one.</p>}
          <Button onClick={() => void run()} disabled={!ready || Boolean(twice) || progress !== null}>{progress === null ? `Import ${file.rows.length} rows` : `Importing, ${progress} of ${file.rows.length} done…`}</Button>
        </div></Panel></>}
    </div>
  );
}
