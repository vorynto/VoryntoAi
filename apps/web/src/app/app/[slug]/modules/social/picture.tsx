"use client";
import { cx } from "@/components/ui";
export type Picture = { design: string | null; asset: string | null };
export type Pictures = { posters: { id: string; name: string; version: string }[]; photos: { id: string; name: string }[] };
/** Approved posters first, then the brand's photos. */
export function PicturePicker({ options, value, onChange }: { options: Pictures; value: Picture; onChange: (p: Picture) => void }) {
  const cell = (on: boolean) => cx("grid aspect-square place-items-center overflow-hidden rounded-lg border bg-sunken text-xs", on && "outline-2 outline-brand");
  return (
    <div className="-mx-1 grid max-h-80 grid-cols-3 gap-2 overflow-y-auto p-1">
      <button type="button" aria-pressed={!value.design && !value.asset} onClick={() => onChange({ design: null, asset: null })} className={cell(!value.design && !value.asset)}>No picture</button>
      {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
      {options.posters.map((p) => <button key={p.id} type="button" aria-pressed={value.design === p.id} aria-label={`Use poster ${p.name}`} title={p.name} onClick={() => onChange({ design: p.id, asset: null })} className={cell(value.design === p.id)}><img src={`/api/designs/preview/${p.version}`} alt="" loading="lazy" className="size-full object-contain" /></button>)}
      {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
      {options.photos.map((p) => <button key={p.id} type="button" aria-pressed={value.asset === p.id} aria-label={`Use photo ${p.name}`} title={p.name} onClick={() => onChange({ design: null, asset: p.id })} className={cell(value.asset === p.id)}><img src={`/api/assets/${p.id}`} alt="" loading="lazy" className="size-full object-cover" /></button>)}
    </div>
  );
}
