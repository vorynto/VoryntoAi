import Link from "next/link";
import { format as sizeOf, FORMATS, LANGUAGES, OBJECTIVES } from "@vorynto/poster/model";
import { CALENDAR_KINDS, CHANNEL_KEYS, STEP_KINDS } from "@vorynto/poster/plan";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Field, Notice, SelectField, TextField } from "@/components/ui";
import { dayName, toIndia } from "@/lib/calendar";
import { DOES } from "@/lib/command";
import { errorMessage } from "@/lib/errors";
import { dateTime, humanize } from "@/lib/format";
import { saveStep, skip } from "./actions";
import type { Result, Step } from "./data";
type Details = { format?: string; brief?: Record<string, string>; channels?: string[]; at?: string | null; details?: string; priority?: string; due?: string | null; kind?: string; notes?: string; from?: string; to?: string };
const CHANNELS: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", x: "X", whatsapp: "WhatsApp status" };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
export const needsWords = (s: Step) => (s.kind === "poster" || s.kind === "post") && ((s.details as Details).brief?.message ?? "").length < 5;

function summary(s: Step): [string, string][] {
  const d = s.details as Details, b = d.brief ?? {}; const rows: [string, string | undefined | null][] = s.kind === "site_check" ? [] : s.kind === "task" ? [["Due", d.due && dayName(d.due)], ["Priority", d.priority === "normal" ? "" : humanize(d.priority ?? "")], ["Details", d.details]]
    : s.kind === "calendar" ? [["What", humanize(d.kind ?? "")], ["When", d.from && (d.to && d.to !== d.from ? `${dayName(d.from)} to ${dayName(d.to)}` : dayName(d.from))], ["Notes", d.notes]]
    : [["About", b.message], ...(s.kind === "poster" ? [["Size", sizeOf(d.format ?? "")?.name] as [string, string | undefined]] : [["Channels", (d.channels ?? []).map((c) => CHANNELS[c] ?? c).join(", ")], ["Post it", d.at ? dateTime(d.at) : "No date yet"]] as [string, string][]), ["Language", b.language === "en" ? "" : LANGUAGES[b.language as keyof typeof LANGUAGES]],
      ["Offer or price", b.offer], ["Date shown", b.when], ["Place", b.where], ["Phone", b.phone], ["Website", b.website]];
  return rows.filter((r): r is [string, string] => Boolean(r[1]));
}
function Edit({ s, slug, version }: { s: Step; slug: string; version: number }) {
  const d = s.details as Details, b = d.brief ?? {}; const at = (n: string) => `${n}-${s.id}`; const text = (label: string, name: string, max: number) => <TextField label={label} name={name} id={at(name)} maxLength={max} defaultValue={b[name]} />;
  return (
    <ActionForm action={saveStep} className="mt-4 space-y-4 rounded-lg bg-sunken p-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="step" value={s.id} /><input type="hidden" name="version" value={version} />
      <TextField label="Name" name="title" id={at("title")} required maxLength={s.kind === "poster" ? 80 : 160} defaultValue={s.title} />
      {(s.kind === "poster" || s.kind === "post") && <><Field label="What it’s about" htmlFor={at("message")}><textarea id={at("message")} name="message" rows={3} required minLength={5} maxLength={s.kind === "poster" ? 600 : 1000} defaultValue={b.message} className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Purpose" name="objective" id={at("objective")} defaultValue={b.objective} options={options(OBJECTIVES)} /><SelectField label="Language" name="language" id={at("language")} defaultValue={b.language} options={options(LANGUAGES)} />
          {s.kind === "poster" ? <SelectField label="Size" name="format" id={at("format")} defaultValue={d.format} options={FORMATS.map((f) => ({ value: f.key, label: f.name }))} /> : <TextField label="When to post it" name="at" id={at("at")} type="datetime-local" defaultValue={d.at ? toIndia(d.at) : ""} />}</div>
        {s.kind === "post" && <fieldset><legend className="text-sm font-medium">Channels</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{CHANNEL_KEYS.map((c) => <label key={c} className="flex items-center gap-2 text-sm"><input type="checkbox" name="channels" value={c} defaultChecked={d.channels?.includes(c)} className="size-4" />{CHANNELS[c]}</label>)}</div></fieldset>}
        <p className="text-sm text-muted">These are printed exactly as written. Leave out what you don’t need.</p>
        <div className="grid gap-4 sm:grid-cols-2">{text("Offer or price", "offer", s.kind === "poster" ? 40 : 80)}{text("Date and time", "when", 80)}{text("Place", "where", 120)}{text("Phone or WhatsApp", "phone", 40)}{text("Website", "website", s.kind === "poster" ? 80 : 120)}</div></>}
      {s.kind === "task" && <><Field label="Details" htmlFor={at("details")}><textarea id={at("details")} name="details" rows={3} maxLength={2000} defaultValue={d.details} className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="Due" name="due" id={at("due")} type="date" defaultValue={d.due ?? ""} /><SelectField label="Priority" name="priority" id={at("priority")} defaultValue={d.priority} options={options({ low: "Low", normal: "Normal", high: "High" })} /></div></>}
      {s.kind === "calendar" && <><SelectField label="What it is" name="kind" id={at("kind")} defaultValue={d.kind} options={CALENDAR_KINDS.map((k) => ({ value: k, label: humanize(k) }))} />
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="First day" name="from" id={at("from")} type="date" required defaultValue={d.from} /><TextField label="Last day" name="to" id={at("to")} type="date" defaultValue={d.to} /></div>
        <Field label="Notes" htmlFor={at("notes")}><textarea id={at("notes")} name="notes" rows={3} maxLength={2000} defaultValue={d.notes} className="field" /></Field></>}
      <Submit size="sm">Save step</Submit>
    </ActionForm>
  );
}
export function StepCard({ s, n, slug, version, open, result }: { s: Step; n: number; slug: string; version: number; open: boolean; result?: Result }) {
  const skipped = s.status === "skipped", done = s.status === "done"; const rows = summary(s); const empty = needsWords(s) && !done && !skipped;
  const button = (yes: boolean) => <ActionForm action={skip}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="step" value={s.id} /><input type="hidden" name="version" value={version} /><input type="hidden" name="skip" value={yes ? "yes" : "no"} /><Submit size="sm" variant="ghost">{yes ? "Skip" : "Put it back"}<span className="sr-only"> step {n}</span></Submit></ActionForm>;
  return (
    <li className="rounded-xl border bg-surface p-5"><div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-sm text-muted">{n}. {STEP_KINDS[s.kind]}{!skipped && <>, by {DOES[s.kind]}</>}</p><h3 className={skipped ? "text-base break-words text-muted line-through" : "text-base break-words"}>{s.title}</h3></div>
      {done ? result ? <Link href={result.href} className="flex items-center gap-3 text-sm font-semibold text-link"><Badge tone={result.tone}>{result.label}</Badge><span className="underline">Open</span></Link> : <span className="text-sm text-muted">Done. It was deleted later, or you can’t see it.</span> : skipped ? <span className="flex items-center gap-2"><Badge>Skipped</Badge>{open && button(false)}</span> : null}</div>
      {!skipped && rows.length > 0 && <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[8rem_1fr]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="mb-1 break-words whitespace-pre-line sm:mb-0">{v}</dd></div>)}</dl>}
      {!done && !skipped && (s.error || empty) && <div className="mt-3"><Notice tone="warn">{s.error ? errorMessage({ message: s.error }) : "Say what this is about before you approve."}</Notice></div>}
      {open && !done && !skipped && <div className="mt-3 flex flex-wrap items-start gap-x-2">{s.kind !== "site_check" && <details className="min-w-0 grow" open={empty}><summary className="py-1.5 text-sm font-semibold text-link">Edit<span className="sr-only"> step {n}</span></summary><Edit s={s} slug={slug} version={version} /></details>}{button(true)}</div>}
    </li>
  );
}
