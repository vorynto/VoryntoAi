"use client";
import Link from "next/link";
import { format as sizeOf, FORMATS } from "@vorynto/poster/model";
import { ActionForm, Submit } from "@/components/form";
import { Panel, StatusBadge } from "@/components/ui";
import { makeSizes } from "../actions";
import { OwnSize } from "../own-size";

export type Size = { id: string; format: string; status: string; version: string | null; /** Made from an earlier version of the original. */ behind: boolean };
type Props = { slug: string; design: string; format: string; /** The original first, then the sizes made from it. */ family: Size[]; original: boolean; canMake: boolean; dirty: boolean };
/** Every size of one poster. New ones are made from the original, so they all say the same. */
export function Sizes({ slug, design, format, family, original, canMake, dirty }: Props) {
  const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="design" value={design} /></>; const name = (k: string) => sizeOf(k)?.name ?? k;
  const left = FORMATS.filter((f) => f.key !== format && !family.some((s) => s.format === f.key)); const make = original && canMake;
  if (family.length < 2 && !make) return null;
  return (
    <Panel title="Other sizes" description={make ? "Words, pictures and colours carry over, and everything is placed afresh for the new shape. It doesn’t use your poster allowance." : undefined}>
      {family.length > 1 && <ul className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{family.map((s, i) => (
        <li key={s.id} className="flex flex-col rounded-lg border p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
          <Link href={`/app/${slug}/modules/poster_design/${s.id}`} aria-current={s.id === design ? "page" : undefined} className="group block"><span className="grid h-32 place-items-center rounded bg-sunken p-2">{s.version && <img src={`/api/designs/preview/${s.version}`} alt="" loading="lazy" className="max-h-28 max-w-full rounded-sm" />}</span>
            <span className="mt-2 block text-sm font-medium group-hover:text-link">{name(s.format)}{i === 0 && " (original)"}</span></Link>
          <span className="mt-1.5 flex flex-wrap items-center gap-2"><StatusBadge status={s.status} />{s.id === design && <span className="text-xs font-semibold text-muted">Open</span>}</span>
          {s.behind && <div className="mt-2 border-t pt-2 text-sm"><p className="text-muted">The original has changed since.</p>{make && <ActionForm action={makeSizes} confirm={`Make ${name(s.format)} again from the original? Changes made only in this size stay in its history.`} className="mt-1.5">{hidden}<input type="hidden" name="format" value={s.format} /><Submit size="sm" variant="secondary" disabled={dirty} pendingLabel="Making…">Make it again</Submit></ActionForm>}</div>}
        </li>))}</ul>}
      {make && <ActionForm action={makeSizes} className="space-y-4" resetOnOk>{hidden}
        {left.length > 0 && <fieldset><legend className="text-sm font-medium">Make it in</legend><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{left.map((f) => <label key={f.key} className="flex items-start gap-2 text-sm"><input type="checkbox" name="format" value={f.key} className="mt-0.5" /><span>{f.name}<span className="block text-muted">{f.print ? "Print" : `${f.width} × ${f.height}`}</span></span></label>)}</div></fieldset>}
        <details><summary className="text-sm font-semibold text-link">Type your own size</summary><div className="mt-3 max-w-xl"><OwnSize required={false} /></div></details>
        <Submit size="sm" disabled={dirty} pendingLabel="Making…">Make these sizes</Submit>{dirty && <p className="text-sm text-muted">Save your changes first.</p>}
      </ActionForm>}
      {!original && canMake && <p className="text-sm text-muted">To change the words in every size, change <Link href={`/app/${slug}/modules/poster_design/${family[0]!.id}`} className="font-semibold text-link">the original</Link>, then make the sizes again from there.</p>}
    </Panel>
  );
}
