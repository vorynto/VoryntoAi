"use client";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Field, Notice, SelectField, TextField } from "@/components/ui";
import type { Channel } from "@/lib/social";
import { LANGUAGES, OBJECTIVES } from "@vorynto/poster/model";
import type { PostBrief } from "@vorynto/poster/post";
import { requestPost } from "./actions";
import { PicturePicker, type Picture, type Pictures } from "./picture";
export type FormBrand = { id: string; name: string } & Pictures;
export type Initial = { post?: string; brand?: string; title?: string; channels?: string[]; brief?: Partial<PostBrief>; picture?: Picture; at?: string };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
export function PostForm({ slug, brands, channels, initial, requestKey, ai }: { slug: string; brands: FormBrand[]; channels: Channel[]; initial: Initial; requestKey: string; ai: { ready: boolean; blocked?: string } }) {
  const b = initial.brief; const [brandId, setBrand] = useState(initial.brand ?? brands[0]!.id); const brand = brands.find((x) => x.id === brandId) ?? brands[0]!;
  const [picture, setPicture] = useState<Picture>(initial.picture ?? { design: null, asset: null }); const editing = Boolean(initial.post);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_19rem]">
      <ActionForm action={requestPost} className="space-y-8">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="key" value={requestKey} /><input type="hidden" name="design" value={picture.design ?? ""} /><input type="hidden" name="asset" value={picture.asset ?? ""} />{editing && <><input type="hidden" name="post" value={initial.post} /><input type="hidden" name="brand" value={brand.id} /></>}
        <section className="space-y-4 rounded-xl border bg-surface p-5">
          <h2 className="text-lg">What’s it about?</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {editing ? <div><p className="text-sm font-medium">Brand</p><p className="mt-2 text-sm">{brand.name}</p></div> : <SelectField label="Brand" name="brand" value={brandId} onChange={(e) => { setBrand(e.target.value); setPicture({ design: null, asset: null }); }} options={brands.map((x) => ({ value: x.id, label: x.name }))} />}
            <SelectField label="Purpose" name="objective" defaultValue={b?.objective ?? "offer"} options={options(OBJECTIVES)} /><SelectField label="Language" name="language" defaultValue={b?.language ?? "en"} options={options(LANGUAGES)} />
          </div>
          <Field label="Describe it" hint="A few sentences are enough. What’s happening, and why should people care?" htmlFor="message"><textarea id="message" name="message" rows={4} required minLength={5} maxLength={1000} defaultValue={b?.message} aria-describedby="message-hint" className="field" /></Field>
          <TextField label="Who it’s for (optional)" name="audience" maxLength={200} defaultValue={b?.audience} />
        </section>
        <fieldset className="rounded-xl border bg-surface p-5"><legend className="sr-only">Channels</legend><h2 className="text-lg" aria-hidden="true">Channels</h2><p className="mt-1 text-sm text-muted">Each one gets its own caption, which you can edit.</p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">{channels.map((c) => <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="channels" value={c.key} defaultChecked={(initial.channels ?? ["instagram", "facebook"]).includes(c.key)} className="size-4" />{c.name}</label>)}</div>
        </fieldset>
        <section className="space-y-4 rounded-xl border bg-surface p-5">
          <div><h2 className="text-lg">Exact details</h2><p className="mt-1 text-sm text-muted">These go under the caption exactly as you type them. AI never changes them. Leave out anything you don’t need.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Offer or price" name="offer" maxLength={80} defaultValue={b?.offer} /><TextField label="Date and time of the offer or event" name="when" maxLength={80} defaultValue={b?.when} />
            <TextField label="Place" name="where" maxLength={120} defaultValue={b?.where} /><TextField label="Phone or WhatsApp" name="phone" maxLength={40} defaultValue={b?.phone} />
            <TextField label="Website" name="website" maxLength={120} defaultValue={b?.website} /><TextField label="Your hashtags" name="hashtags" maxLength={200} defaultValue={b?.hashtags} placeholder="#KaveriCoffee" />
          </div>
        </section>
        <section className="grid gap-4 rounded-xl border bg-surface p-5 sm:grid-cols-2">
          {!editing && <TextField label="When to post it (optional)" name="at" type="datetime-local" defaultValue={initial.at} hint="India time. You can set or move this later." />}
          <TextField label="Post name (optional)" name="title" maxLength={160} defaultValue={initial.title} hint="Only your team sees this." />
        </section>
        <div className="space-y-3">{editing && <Notice tone="warn">This replaces the captions you have now.</Notice>}
          <div className="flex flex-wrap gap-3">{ai.ready && <Submit size="lg" name="mode" value="ai" disabled={Boolean(ai.blocked)} pendingLabel="Starting…">Write captions with AI</Submit>}<Submit size="lg" name="mode" value="own" variant={ai.ready ? "secondary" : "primary"} pendingLabel="Saving…">{ai.ready ? "Start from my own words" : "Create the post"}</Submit></div>
          <p className="max-w-prose text-sm text-muted">{!ai.ready ? "AI writing isn’t switched on, so each caption starts from your own words." : (ai.blocked ?? "AI writing uses one AI credit. Starting from your own words is free.")}</p></div>
      </ActionForm>
      <section aria-label="Picture" className="rounded-xl border bg-surface p-5 lg:sticky lg:top-24">
        <h2 className="text-lg">Picture</h2><p className="mt-1 mb-4 text-sm text-muted">Approved posters and photos for {brand.name}. Instagram needs one.</p>
        <PicturePicker options={brand} value={picture} onChange={setPicture} />
        <p className="mt-4 border-t pt-4 text-sm text-muted">Need something new? <Link href={`/app/${slug}/modules/poster_design/new`} className="text-link underline">Make a poster</Link> or <Link href={`/app/${slug}/brands/${brand.id}`} className="text-link underline">add photos to the brand</Link>.</p>
      </section>
    </div>
  );
}
