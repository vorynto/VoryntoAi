"use client";
import { useRef } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Button } from "@/components/ui";
import { FACT_KINDS, type FactKind } from "@/lib/command";
import { keep } from "../actions";
type Part = { n: number; kind: string; title: string; body: string; kept: boolean };
export function Parts({ slug, asset, parts }: { slug: string; asset: string; parts: Part[] }) {
  const list = useRef<HTMLUListElement>(null), open = parts.some((p) => !p.kept); const all = (on: boolean) => list.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((x) => { x.checked = on; });
  return (
    <ActionForm action={keep} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="asset" value={asset} />
      {open && <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => all(true)}>Tick all</Button><Button type="button" size="sm" variant="ghost" onClick={() => all(false)}>Untick all</Button></div>}
      <ul ref={list} aria-label="Parts" className="space-y-3">{parts.map((p) => { const words = <span className="min-w-0 flex-1"><span className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0 font-semibold break-words">{p.title}</span>{p.kept ? <Badge tone="good">Kept</Badge> : <span className="text-sm text-muted">{FACT_KINDS[p.kind as FactKind]}</span>}</span><span className="mt-1.5 block text-sm break-words whitespace-pre-line">{p.body}</span></span>; return (
        <li key={p.n} className="rounded-xl border bg-surface">{p.kept ? <div className="flex p-4">{words}</div> : <label className="flex cursor-pointer gap-3 p-4"><input type="checkbox" name="part" value={p.n} aria-label={p.title} className="mt-1 size-4 shrink-0" />{words}</label>}</li>); })}</ul>
      {open && <div className="sticky bottom-0 -mx-1 border-t bg-bg px-1 py-3"><Submit>Keep as facts</Submit></div>}
    </ActionForm>
  );
}
