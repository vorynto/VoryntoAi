"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Button, Field, Notice, TextField } from "@/components/ui";
import { peopleColumns } from "@/lib/email-campaigns";
import { parseCsv } from "@/lib/leads";
import { addLeads, addPeople, importPeople } from "../actions";
const MAX = 20_000, BATCH = 500;
type P = { slug: string; brand: string; groups: string[] };
const HOW = "Such as: signed up at the shop counter in December, or ticked the box at checkout.";
const agree = "These people agreed to get marketing emails from us.";
const Group = ({ groups, id }: { groups: string[]; id: string }) => <><TextField label="Group (optional)" name="group" id={id} list={`${id}-list`} maxLength={60} hint="So you can write to them separately." /><datalist id={`${id}-list`}>{groups.map((g) => <option key={g} value={g} />)}</datalist></>;
export function TypePeople({ slug, brand, groups }: P) {
  return <ActionForm action={addPeople} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={brand} />
    <Field label="People" htmlFor="people" hint="One on each line: an address, or a name and an address."><textarea id="people" name="people" rows={4} required aria-describedby="people-hint" placeholder="Priya, priya@example.com" className="field" /></Field><Group groups={groups} id="type-group" />
    <TextField label="How they agreed" name="note" id="type-note" required minLength={3} maxLength={300} hint={HOW} /><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agreed" required className="mt-0.5 size-4" />{agree}</label><Submit>Add</Submit></ActionForm>;
}
type Done = { added: number; existing: number; stopped: number; skipped: number[]; cut?: string };
export function UploadPeople({ slug, brand, groups }: P) {
  const [file, setFile] = useState<{ name: string; rows: { email: string; name: string }[] } | null>(null), [error, setError] = useState(""), [at, setAt] = useState<number | null>(null), [done, setDone] = useState<Done | null>(null), [note, setNote] = useState(""), [group, setGroup] = useState(""), [agreed, setAgreed] = useState(false);
  async function read(f?: File) {
    setDone(null); setError(""); setFile(null); if (!f) return; if (/\.xlsx?$/i.test(f.name)) return setError("That’s an Excel file. In Excel, choose Save As and pick CSV, then upload that.");
    const [header, ...rows] = parseCsv(await f.text()); if (!header || !rows.length) return setError("That file has no rows under its heading row."); if (rows.length > MAX) return setError("Upload up to 20,000 rows at a time. Split the file and try again.");
    const c = peopleColumns(header, rows[0]!); if (c.email < 0) return setError("We couldn’t find a column of email addresses. Give it the heading “Email” and try again."); setFile({ name: f.name, rows: rows.map((r) => ({ email: r[c.email] ?? "", name: c.name < 0 ? "" : (r[c.name] ?? "") })) });
  }
  async function run() {
    if (!file) return; const t: Done = { added: 0, existing: 0, stopped: 0, skipped: [] };
    for (let i = 0; i < file.rows.length; i += BATCH) { setAt(i); const r = await importPeople(slug, { brand, group, note, agreed, rows: file.rows.slice(i, i + BATCH) }).catch(() => ({ error: "The connection dropped. Upload the same file again: nobody is added twice." })); if ("error" in r) { t.cut = r.error; break; } t.added += r.added; t.existing += r.existing; t.stopped += r.stopped; t.skipped.push(...r.skipped.map((n) => n + i + 1)); }
    setAt(null); setDone(t); setFile(null); setAgreed(false);
  }
  return <div className="space-y-4">{done && <Notice tone={done.cut ? "warn" : "info"} title={`${done.added} ${done.added === 1 ? "person" : "people"} added`}>{[done.existing && `${done.existing} were already there.`, done.stopped && `${done.stopped} asked to stop, so they weren’t added.`, done.skipped.length && `No valid address in ${done.skipped.length} rows: ${done.skipped.slice(0, 20).join(", ")}${done.skipped.length > 20 ? "…" : ""}.`, done.cut && `Stopped early: ${done.cut}`].filter(Boolean).join(" ")}</Notice>}
    <div><label htmlFor="csv" className="mb-1.5 block text-sm font-medium">CSV file</label><input key={done ? "again" : "first"} id="csv" type="file" accept=".csv,text/csv,.txt" className="file-field" disabled={at !== null} onChange={(e) => void read(e.target.files?.[0])} /><p className="mt-1.5 text-sm text-muted">With a heading row and a column called Email. A column called Name is used too.</p></div>{error && <Notice tone="danger">{error}</Notice>}
    {file && <><p className="text-sm">{file.rows.length} rows in {file.name}. The first is <strong className="break-all">{file.rows[0]!.email || "empty"}</strong>.</p><TextField label="Group (optional)" name="" id="file-group" maxLength={60} value={group} onChange={(e) => setGroup(e.target.value)} hint={groups.length ? `You have: ${groups.slice(0, 8).join(", ")}.` : "So you can write to them separately."} /><TextField label="How they agreed" name="" id="file-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} hint={HOW} /><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4" />{agree}</label>
      <Button onClick={() => void run()} disabled={!agreed || note.trim().length < 3 || at !== null}>{at === null ? `Add ${file.rows.length} rows` : `Adding, ${at} of ${file.rows.length} done…`}</Button></>}</div>;
}
export const FromLeads = ({ slug, brand, groups }: P) => <ActionForm action={addLeads} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={brand} /><p className="text-sm text-muted">Adds leads of this brand who have an email address and whose consent is recorded as “agreed”. Anyone who declined is left out.</p><Group groups={groups} id="lead-group" /><Submit>Add leads who agreed</Submit></ActionForm>;
