"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Button } from "@/components/ui";
import type { Stage } from "../data";
import { saveStages } from "../actions";
type Row = { key: string; id: string; name: string; kind: string };
export function Stages({ slug, stages }: { slug: string; stages: Stage[] }) {
  const [rows, setRows] = useState<Row[]>(stages.map((s) => ({ ...s, key: s.id }))); const open = rows.filter((r) => r.kind === "open").length;
  const swap = (i: number, j: number) => setRows(rows.map((r, k) => (k === i ? rows[j]! : k === j ? rows[i]! : r)));
  const add = () => setRows([...rows.slice(0, open), { key: crypto.randomUUID(), id: "", name: "", kind: "open" }, ...rows.slice(open)]);
  return (
    <ActionForm action={saveStages} className="space-y-4"><input type="hidden" name="slug" value={slug} />
      <ol className="space-y-2">{rows.map((r, i) => <li key={r.key} className="flex flex-wrap items-center gap-2"><input type="hidden" name="stage_id" value={r.id} />
        <input name="stage_name" aria-label={r.kind === "won" ? "Name for won leads" : r.kind === "lost" ? "Name for lost leads" : `Stage ${i + 1}`} value={r.name} onChange={(e) => setRows(rows.map((x) => (x === r ? { ...x, name: e.target.value } : x)))} required maxLength={40} className="field min-w-0 flex-1 basis-40" />
        {r.kind === "open" ? <span className="flex gap-1"><Button size="sm" variant="ghost" aria-label={`Move ${r.name || "stage"} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}>Up</Button><Button size="sm" variant="ghost" aria-label={`Move ${r.name || "stage"} down`} disabled={i >= open - 1} onClick={() => swap(i, i + 1)}>Down</Button><Button size="sm" variant="ghost" aria-label={`Remove ${r.name || "stage"}`} disabled={open === 1} onClick={() => setRows(rows.filter((x) => x !== r))}>Remove</Button></span> : <span className="text-sm text-muted">{r.kind === "won" ? "Counts as won" : "Counts as lost"}</span>}</li>)}</ol>
      <div className="flex flex-wrap gap-2"><Submit size="sm">Save pipeline</Submit><Button size="sm" variant="secondary" disabled={open >= 13} onClick={add}>Add a stage</Button></div>
    </ActionForm>
  );
}
