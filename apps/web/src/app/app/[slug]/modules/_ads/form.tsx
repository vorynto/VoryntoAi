"use client";
import { useState } from "react";
import { AD_GOALS, goalsFor, type AdBrief, type AdPlatform } from "@vorynto/poster/ads";
import { LANGUAGES } from "@vorynto/poster/model";
import { ActionForm, Submit } from "@/components/form";
import { Field, Notice, SelectField, TextField } from "@/components/ui";
import { adDays } from "@/lib/ads";
import { money } from "@/lib/format";
import { saveAdPlan } from "./actions";
export type AdFormBrand = { id: string; name: string; website: string | null; posters: { id: string; name: string }[] };
export type AdInitial = { plan?: string; revision?: string; approved?: boolean; brand?: string; name?: string; goal?: string; url?: string; daily?: string; target?: string; from: string; to: string; details?: { places?: string; youngest?: number | null; oldest?: number | null; interests?: string }; brief?: Partial<AdBrief>; design?: string | null };
const box = "space-y-4 rounded-xl border bg-surface p-5";
export function AdForm({ slug, platform, brands, initial: i, requestKey, ai }: { slug: string; platform: AdPlatform; brands: AdFormBrand[]; initial: AdInitial; requestKey: string; ai: { ready: boolean; blocked?: string } }) {
  const [brandId, setBrand] = useState(i.brand ?? brands[0]!.id); const brand = brands.find((x) => x.id === brandId) ?? brands[0]!; const [cost, setCost] = useState({ daily: i.daily ?? "", from: i.from, to: i.to }); const editing = Boolean(i.plan), meta = platform === "meta_ads";
  const days = cost.from && cost.to ? adDays(cost.from, cost.to) : 0; const most = Number(cost.daily.replace(/[,\s₹]/g, "")) * days; const set = (k: keyof typeof cost) => (e: { target: { value: string } }) => setCost((c) => ({ ...c, [k]: e.target.value }));
  return (
    <ActionForm action={saveAdPlan} className="max-w-3xl space-y-8">
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="platform" value={platform} /><input type="hidden" name="key" value={requestKey} />{editing && <><input type="hidden" name="plan" value={i.plan} /><input type="hidden" name="revision" value={i.revision} /></>}{(editing || brands.length === 1) && <input type="hidden" name="brand" value={brand.id} />}
      <section className={box}><h2 className="text-lg">What are you advertising?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {!editing && brands.length > 1 && <SelectField label="Brand" name="brand" value={brandId} onChange={(e) => setBrand(e.target.value)} options={brands.map((x) => ({ value: x.id, label: x.name }))} />}
          <SelectField label="What you want from it" name="goal" defaultValue={i.goal ?? "leads"} options={goalsFor(platform).map((g) => ({ value: g, label: AD_GOALS[g] }))} />
          <SelectField label="Language" name="language" defaultValue={i.brief?.language ?? "en"} options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} />
        </div>
        <Field label="Describe it" hint="What it is, and why someone should choose it. Short sentences work best." htmlFor="about"><textarea id="about" name="about" rows={4} required minLength={5} maxLength={1000} defaultValue={i.brief?.about} aria-describedby="about-hint" className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Offer or price (optional)" name="offer" maxLength={80} defaultValue={i.brief?.offer} hint="Goes in the ad exactly as you type it." /><TextField label="Who it’s for (optional)" name="audience" maxLength={200} defaultValue={i.brief?.audience} />
        </div>
        <TextField key={`url-${brand.id}`} label="Page the ad opens" name="url" type="url" maxLength={500} defaultValue={i.url ?? brand.website ?? ""} placeholder="https://" hint="A landing page about this one thing works better than a home page." />
      </section>
      <section className={box}><h2 className="text-lg">Who should see it?</h2>
        <TextField label="Places" name="places" maxLength={200} defaultValue={i.details?.places} placeholder="Chennai, and 10 km around Tambaram" hint={`You choose these again in ${meta ? "Meta" : "Google"}. Writing them here lets your approver check them.`} />
        {meta && <div className="grid gap-4 sm:grid-cols-[8rem_8rem_1fr]"><TextField label="Youngest age" name="youngest" type="number" min={13} max={65} defaultValue={i.details?.youngest ?? ""} /><TextField label="Oldest age" name="oldest" type="number" min={13} max={65} defaultValue={i.details?.oldest ?? ""} /><TextField label="Interests (optional)" name="interests" maxLength={300} defaultValue={i.details?.interests} placeholder="Coffee, home cooking" /></div>}
      </section>
      <section className={box}><h2 className="text-lg">Budget and dates</h2>
        <div className="grid gap-4 sm:grid-cols-3"><TextField label="Daily budget in rupees" name="daily" inputMode="decimal" required defaultValue={i.daily} onChange={set("daily")} /><TextField label="First day" name="from" type="date" required defaultValue={i.from} onChange={set("from")} /><TextField label="Last day" name="to" type="date" required defaultValue={i.to} onChange={set("to")} /></div>
        {most > 0 && <p className="text-sm" aria-live="polite">That’s up to <strong>{money(Math.round(most * 100))}</strong> over {days === 1 ? "1 day" : `${days} days`}. You pay {meta ? "Meta" : "Google"} directly, and taxes are extra.</p>}
        <TextField label="The most a result is worth to you, in rupees (optional)" name="target" inputMode="decimal" defaultValue={i.target} hint="A result is whatever you’re paying for, such as one enquiry. Later we compare what each one really cost with this." />
      </section>
      <section className={box}>
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="Plan name (optional)" name="name" maxLength={120} defaultValue={i.name} hint="Use it as the campaign name too, so results match up." />
          {meta && <SelectField key={`design-${brand.id}`} label="Picture" name="design" defaultValue={i.design ?? ""} placeholder="I’ll add my own in Meta" options={brand.posters.map((p) => ({ value: p.id, label: p.name }))} hint="Approved posters for this brand." />}</div>
      </section>
      <div className="space-y-3">{i.approved && <Notice tone="warn">This plan is approved or waiting for approval. Changing it means it has to be approved again.</Notice>}
        <div className="flex flex-wrap gap-3">{editing && <Submit size="lg" name="mode" value="keep" pendingLabel="Saving…">Save changes</Submit>}{ai.ready && <Submit size="lg" name="mode" value="ai" variant={editing ? "secondary" : "primary"} disabled={Boolean(ai.blocked)} pendingLabel="Starting…">{editing ? "Save and write new words with AI" : "Write the ad with AI"}</Submit>}{!editing && <Submit size="lg" name="mode" value="own" variant={ai.ready ? "secondary" : "primary"} pendingLabel="Saving…">{ai.ready ? "Start from my own words" : "Create the plan"}</Submit>}</div>
        <p className="max-w-prose text-sm text-muted">{!ai.ready ? "AI writing isn’t switched on, so the ad starts from your own words." : (ai.blocked ?? `AI writing uses one AI credit.${editing ? " It replaces the words you have now." : ""}`)} Nothing is sent to {meta ? "Meta" : "Google"} from here.</p></div>
    </ActionForm>
  );
}
