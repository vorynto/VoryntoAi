"use client";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { cx, Field, Notice, SelectField, TextField } from "@/components/ui";
import { format, FORMATS, LANGUAGES, OBJECTIVES, STYLES, type Brief } from "@vorynto/poster/model";
import { requestPoster, uploadAsset } from "./actions";
import { OwnSize } from "./own-size";
export type BriefBrand = { id: string; name: string; hasLogo: boolean; photos: { id: string; name: string }[] };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
export function BriefForm({ slug, brands, initial, idea, requestKey, ai, blocked }: {
  slug: string; brands: BriefBrand[]; initial?: { design: string; brand: string; name: string; format: string; brief: Brief }; idea?: { name: string; message: string } | null; requestKey: string; ai: string; blocked?: string;
}) {
  const b = initial?.brief; const [brandId, setBrand] = useState(initial?.brand ?? brands[0]!.id); const [photo, setPhoto] = useState(b?.photoId ?? ""); const brand = brands.find((x) => x.id === brandId) ?? brands[0]!;
  const [size, setSize] = useState(initial?.format ?? "instagram_square");
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_19rem]">
      <ActionForm action={requestPoster} className="space-y-8">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={requestKey} /><input type="hidden" name="photo" value={photo} />{initial && <><input type="hidden" name="design" value={initial.design} /><input type="hidden" name="brand" value={initial.brand} /></>}
        <section className="space-y-4 rounded-xl border bg-surface p-5">
          <h2 className="text-lg">What’s it for?</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {initial ? <div><p className="text-sm font-medium">Brand</p><p className="mt-2 text-sm">{brand.name}</p></div> : <SelectField label="Brand" name="brand" value={brandId} onChange={(e) => { setBrand(e.target.value); setPhoto(""); }} options={brands.map((x) => ({ value: x.id, label: x.name }))} />}
            <SelectField label="Purpose" name="objective" defaultValue={b?.objective ?? "offer"} options={options(OBJECTIVES)} />
          </div>
          <Field label="Describe it" hint="A sentence or two is enough. What are you promoting, and why should people care?" htmlFor="message"><textarea id="message" name="message" rows={3} required minLength={5} maxLength={600} defaultValue={b?.message ?? idea?.message} aria-describedby="message-hint" className="field" /></Field>
          <div className="grid gap-4 sm:grid-cols-3"><SelectField label="Language" name="language" defaultValue={b?.language ?? "en"} options={options(LANGUAGES)} /><SelectField label="Style" name="style" defaultValue={b?.style ?? "bold"} options={options(STYLES)} />
            <Field label="Size" htmlFor="format"><select id="format" name="format" value={size} onChange={(e) => setSize(e.target.value)} className="field">{[...new Set(FORMATS.map((f) => f.group))].map((g) => <optgroup key={g} label={g}>{FORMATS.filter((f) => f.group === g).map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}</optgroup>)}<optgroup label="Your own size">{initial && !FORMATS.some((f) => f.key === initial.format) && <option value={initial.format}>{format(initial.format)?.name}</option>}<option value="own">Type a size…</option></optgroup></select></Field></div>
          {size === "own" && <OwnSize />}
          <TextField label="Who it’s for (optional)" name="audience" maxLength={200} defaultValue={b?.audience} />
        </section>
        <section className="space-y-4 rounded-xl border bg-surface p-5">
          <div><h2 className="text-lg">Exact details</h2><p className="mt-1 text-sm text-muted">These are printed exactly as you type them. AI never changes them. Leave out anything you don’t need.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Offer or price" name="offer" maxLength={40} defaultValue={b?.offer} /><TextField label="Date and time" name="when" maxLength={80} defaultValue={b?.when} />
            <TextField label="Place" name="where" maxLength={120} defaultValue={b?.where} /><TextField label="Phone or WhatsApp" name="phone" maxLength={40} defaultValue={b?.phone} />
            <TextField label="Website" name="website" maxLength={80} defaultValue={b?.website} /><TextField label="Terms" name="terms" maxLength={160} defaultValue={b?.terms} />
          </div>
          <details className="border-t pt-4" open={Boolean(b?.headline || b?.cta || b?.points.length)}><summary className="text-sm font-semibold text-link">Write your own headline, button or points</summary><div className="mt-4 space-y-4">
            <TextField label="Headline" name="headline" maxLength={90} defaultValue={b?.headline} /><TextField label="Button text" name="cta" maxLength={30} defaultValue={b?.cta} />
            <Field label="Points" hint="One per line, up to four." htmlFor="points"><textarea id="points" name="points" rows={4} defaultValue={b?.points.join("\n")} aria-describedby="points-hint" className="field" /></Field></div></details>
        </section>
        <section className="rounded-xl border bg-surface p-5">
          <h2 className="text-lg">Logo and name</h2>
          <label className="mt-3 flex items-start gap-2.5 text-sm"><input type="checkbox" name="show_logo" defaultChecked={b?.showLogo ?? true} className="mt-0.5 size-4" /><span>Show the brand{brand.hasLogo ? "’s logo" : " name"}{!brand.hasLogo && <span className="block text-muted">There’s no logo for {brand.name} yet. <Link href={`/app/${slug}/brands/${brand.id}`} className="text-link underline">Add one</Link></span>}</span></label>
          <div className="mt-4"><TextField label="Poster name (optional)" name="name" maxLength={80} defaultValue={initial?.name ?? idea?.name} hint="Only your team sees this." /></div>
        </section>
        {blocked && <Notice tone="warn">{blocked}</Notice>}
        <div><Submit size="lg" disabled={Boolean(blocked)} pendingLabel="Starting…">Make three designs</Submit><p className="mt-3 max-w-prose text-sm text-muted">{ai} This uses one poster from your allowance. Editing afterwards is free.</p></div>
      </ActionForm>
      <section aria-label="Photo" className="rounded-xl border bg-surface p-5 lg:sticky lg:top-24">
        <h2 className="text-lg">Photo (optional)</h2><p className="mt-1 text-sm text-muted">Only use pictures you have the right to use.</p>
        <div className="mt-4 -mx-1 grid max-h-96 grid-cols-3 gap-2 overflow-y-auto p-1">
          <button type="button" aria-pressed={!photo} onClick={() => setPhoto("")} className={cx("grid aspect-square place-items-center rounded-lg border text-xs", !photo && "outline-2 outline-brand")}>No photo</button>
          {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
          {brand.photos.map((p) => <button key={p.id} type="button" aria-pressed={photo === p.id} aria-label={`Use ${p.name}`} onClick={() => setPhoto(p.id)} className={cx("aspect-square overflow-hidden rounded-lg border", photo === p.id && "outline-2 outline-brand")}><img src={`/api/assets/${p.id}`} alt="" loading="lazy" className="size-full object-cover" /></button>)}
        </div>
        <ActionForm action={uploadAsset} resetOnOk className="mt-4 space-y-3 border-t pt-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={brand.id} /><input type="hidden" name="kind" value="photo" />
          <Field label="Add a photo" hint="PNG, JPEG or WebP, up to 8 MB." htmlFor="photo-file"><ImageInput id="photo-file" name="file" required /></Field><Submit size="sm" variant="secondary" pendingLabel="Uploading…">Upload</Submit></ActionForm>
      </section>
    </div>
  );
}
