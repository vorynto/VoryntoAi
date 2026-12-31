"use client";
import Link from "next/link";
import { useState } from "react";
import { LANGUAGES } from "@vorynto/poster/model";
import { VIDEO_KINDS, VIDEO_SHAPES } from "@vorynto/poster/video";
import { ActionForm, Submit } from "@/components/form";
import { cx, Field, Notice, SelectField, TextField } from "@/components/ui";
import { createVideo } from "../actions";
type Brand = { id: string; name: string; website: string; photos: { id: string; name: string }[] };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
export function NewVideo({ slug, brands, requestKey, ai }: { slug: string; brands: Brand[]; requestKey: string; ai: { ready: boolean; blocked?: string } }) {
  const [brandId, setBrand] = useState(brands[0]!.id), [photos, setPhotos] = useState<string[]>([]); const brand = brands.find((b) => b.id === brandId)!;
  const pick = (p: string) => setPhotos((all) => (all.includes(p) ? all.filter((x) => x !== p) : all.length < 12 ? [...all, p] : all));
  return (
    <ActionForm action={createVideo} className="max-w-3xl space-y-6"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={requestKey} />{photos.map((p) => <input key={p} type="hidden" name="photo" value={p} />)}
      <section className="space-y-4 rounded-xl border bg-surface p-5"><h2 className="text-lg">What’s it about?</h2>
        <Field label="Describe it" hint="A few sentences. Each one can become a scene." htmlFor="about"><textarea id="about" name="about" rows={5} required minLength={5} maxLength={1000} aria-describedby="about-hint" className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Brand" name="brand" value={brandId} onChange={(e) => { setBrand(e.target.value); setPhotos([]); }} options={brands.map((b) => ({ value: b.id, label: b.name }))} /><SelectField label="Kind of video" name="kind" options={options(VIDEO_KINDS)} /><SelectField label="Size" name="shape" options={Object.entries(VIDEO_SHAPES).map(([value, s]) => ({ value, label: s.name }))} /><SelectField label="Language" name="language" options={options(LANGUAGES)} /></div>
        <TextField label="Who it’s for (optional)" name="audience" maxLength={200} /></section>
      <section className="space-y-4 rounded-xl border bg-surface p-5"><div><h2 className="text-lg">Exact details</h2><p className="mt-1 text-sm text-muted">These appear exactly as you type them. The offer gets its own scene, and the rest goes on the closing card. Leave out anything you don’t need.</p></div>
        <TextField label="Offer or price" name="offer" maxLength={80} /><div className="grid gap-4 sm:grid-cols-2"><TextField label="What to do next" name="cta" maxLength={40} hint="For example, Order today." /><TextField label="Phone or WhatsApp" name="phone" maxLength={40} /><TextField key={brandId} label="Website" name="website" maxLength={80} defaultValue={brand.website} /><TextField label="Address" name="place" maxLength={120} /></div></section>
      <section className="rounded-xl border bg-surface p-5"><h2 className="text-lg">Pictures (optional)</h2><p className="mt-1 text-sm text-muted">{brand.photos.length ? "Choose up to 12, in the order they should appear. You can add clips and sound afterwards. Only use pictures you have the right to use." : <>There are no photos for {brand.name} yet. The video will use your brand colours, or you can <Link href={`/app/${slug}/media`} className="text-link underline">add photos to your library</Link> first.</>}</p>
        {brand.photos.length > 0 && <div className="mt-4 -mx-1 grid max-h-96 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-6">{brand.photos.map((p) => { const n = photos.indexOf(p.id); return <button key={p.id} type="button" aria-pressed={n >= 0} aria-label={`Use ${p.name}`} onClick={() => pick(p.id)} className={cx("relative aspect-square overflow-hidden rounded-lg border", n >= 0 && "outline-2 outline-brand")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private images */}
          <img src={`/api/assets/${p.id}?small=1`} alt="" loading="lazy" className="size-full object-cover" />{n >= 0 && <span className="absolute top-1 left-1 grid size-6 place-items-center rounded-full bg-action text-xs font-bold text-on-action">{n + 1}</span>}</button>; })}</div>}</section>
      <section className="rounded-xl border bg-surface p-5"><TextField label="Video name (optional)" name="name" maxLength={120} hint="Only your team sees this." /></section>
      {ai.ready && ai.blocked && <Notice tone="warn">{ai.blocked}</Notice>}
      <div className="space-y-3"><div className="flex flex-wrap gap-3">{ai.ready && <Submit size="lg" name="mode" value="ai" disabled={Boolean(ai.blocked)} pendingLabel="Starting…">Write the script with AI</Submit>}<Submit size="lg" name="mode" value="own" variant={ai.ready ? "secondary" : "primary"} pendingLabel="Saving…">{ai.ready ? "Start from my own words" : "Create the video"}</Submit></div>
        <p className="max-w-prose text-sm text-muted">{ai.ready ? "AI writing uses one AI credit." : "AI writing isn’t switched on, so the scenes start from your own words."} Your video allowance isn’t used until you make the video.</p></div>
    </ActionForm>
  );
}
