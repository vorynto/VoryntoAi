import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Field, PageHeader, Panel, SelectField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { DAYS, hourName, LANGUAGES } from "@/lib/voice";
import { activeBrands } from "../../../tasks/data";
import { saveAssistant } from "../actions";
export const metadata = { title: "Phone assistant" };
export default async function Setup({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ brand?: string }> }) {
  const { slug } = await params, { brand = "" } = await searchParams; const w = await getWorkspace(slug); const f = w.feature("module.voice"); if (!UUID.test(brand) || !f?.has_access || f.release_status === "in_development" || !w.can("calls.manage")) notFound();
  const b = (await activeBrands(w)).find((x) => x.id === brand); if (!b) notFound();
  const { data: a, error } = await w.db.from("voice_assistants").select("*").eq("tenant_id", w.tenant.id).eq("brand_id", brand).maybeSingle(); if (error) throw new Error(error.message);
  const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: hourName(from + i) }));
  return (
    <><Link href={`/app/${slug}/modules/voice`} className="text-sm font-semibold text-link">AI Voice Calling</Link><div className="mt-2"><PageHeader title={`Phone assistant for ${b.name}`} /></div>
      <ActionForm key={a?.updated_at} action={saveAssistant} className="max-w-2xl space-y-5"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={brand} />{!a && <input type="hidden" name="new" value="yes" />}
        <Panel title="What it says"><div className="space-y-5">
          <SelectField label="Language" name="language" defaultValue={a?.language ?? "en"} hint="Write everything below in this language." options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} />
          <Field label="Greeting" htmlFor="greeting" hint="After this, it always says that it’s automated. That can’t be switched off."><textarea id="greeting" name="greeting" rows={2} required maxLength={300} defaultValue={a?.greeting ?? `Hello, this is ${b.name}.`} aria-describedby="greeting-hint" className="field" /></Field>
          <Field label="Questions to ask" htmlFor="questions" hint="One on each line, up to eight. Leave empty to only listen and answer."><textarea id="questions" name="questions" rows={5} defaultValue={(a?.questions ?? []).join("\n")} aria-describedby="questions-hint" className="field" placeholder={"May I have your name?\nWhat are you looking for?\nWhich day suits you?"} /></Field>
          <Field label="How it ends the call" htmlFor="closing"><textarea id="closing" name="closing" rows={2} required maxLength={300} defaultValue={a?.closing ?? "Thank you for your time. Goodbye."} className="field" /></Field></div></Panel>
        <Panel title="Limits" description="When leads may be called, in Indian time. Calls are never made before 10 am or after 9 pm."><div className="space-y-5">
          <fieldset><legend className="text-sm font-medium">Days</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-2 text-sm"><input type="checkbox" name="days" value={i + 1} defaultChecked={(a?.days ?? [1, 2, 3, 4, 5, 6]).includes(i + 1)} className="size-4" />{d}</label>)}</div></fieldset>
          <div className="grid gap-4 sm:grid-cols-3"><SelectField label="From" name="from" defaultValue={String(a?.from_hour ?? 10)} options={hours(10, 20)} /><SelectField label="Until" name="to" defaultValue={String(a?.to_hour ?? 18)} options={hours(11, 21)} /><SelectField label="Longest call" name="minutes" defaultValue={String(a?.max_minutes ?? 5)} options={[1, 2, 3, 5, 10, 15].map((m) => ({ value: String(m), label: m === 1 ? "1 minute" : `${m} minutes` }))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="on" defaultChecked={a?.status !== "off"} className="size-4" />This assistant may call leads</label></div></Panel>
        <Submit>{a ? "Save" : "Save and practise"}</Submit>
      </ActionForm></>
  );
}
