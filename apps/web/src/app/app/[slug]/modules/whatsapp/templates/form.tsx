"use client";
import { useRef, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { Button, Field, SelectField, TextField } from "@/components/ui";
import { blanks, CATEGORIES, fillTemplate, LANGUAGES, type Category } from "@/lib/whatsapp";
import { saveTemplate } from "../actions";
type Start = { id: string; title: string; category: string; language: string; body: string; samples: string[]; footer: string };
export function TemplateForm({ slug, numbers, number, start }: { slug: string; numbers: { value: string; label: string }[]; number?: string; start?: Start }) {
  const box = useRef<HTMLTextAreaElement>(null), [body, setBody] = useState(start?.body ?? ""), [samples, setSamples] = useState<string[]>(start?.samples ?? []), [footer, setFooter] = useState(start?.footer ?? ""), [kind, setKind] = useState<string>(start?.category ?? "utility"); const n = blanks(body);
  const add = () => { const b = box.current!, at = b.selectionStart, next = `{{${(n.at(-1) ?? 0) + 1}}}`; setBody(body.slice(0, at) + next + body.slice(b.selectionEnd)); requestAnimationFrame(() => { b.focus(); b.setSelectionRange(at + next.length, at + next.length); }); };
  return <ActionForm action={saveTemplate} className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]"><div className="space-y-5"><input type="hidden" name="slug" value={slug} />{start && <input type="hidden" name="template" value={start.id} />}
      {number ? <input type="hidden" name="number" value={number} /> : <SelectField label="Number" name="number" options={numbers} />}
      <TextField label="Name" name="title" required maxLength={80} defaultValue={start?.title} hint="Only your team sees this." />
      <fieldset><legend className="text-sm font-medium">What is it about?</legend><div className="mt-2 space-y-2.5">{(Object.keys(CATEGORIES) as Category[]).map((k) => <label key={k} className="flex items-start gap-2.5 text-sm"><input type="radio" name="category" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-0.5 size-4" /><span><span className="font-medium">{CATEGORIES[k][0]}</span><span className="block text-muted">{CATEGORIES[k][1]}</span></span></label>)}</div></fieldset>
      <SelectField label="Language" name="language" defaultValue={start?.language ?? "en"} options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} />
      <div><Field label="Message" htmlFor="body" hint="A blank is filled in for each person. Don’t begin or end with one."><textarea ref={box} id="body" name="body" rows={6} required maxLength={1024} value={body} onChange={(e) => setBody(e.target.value)} aria-describedby="body-hint" className="field" /></Field><div className="mt-2"><Button size="sm" variant="secondary" onClick={add} disabled={n.length >= 5}>Add a blank</Button></div></div>
      {n.map((b, i) => <TextField key={b} id={`sample-${b}`} label={`Example for blank ${b}`} name="value" required maxLength={200} value={samples[i] ?? ""} onChange={(e) => setSamples(Array.from({ length: Math.max(n.length, samples.length) }, (_, k) => (k === i ? e.target.value : (samples[k] ?? ""))))} hint={i === 0 ? "Made-up examples. WhatsApp’s reviewers read them." : undefined} />)}
      <TextField label="Small print (optional)" name="footer" maxLength={60} value={footer} onChange={(e) => setFooter(e.target.value)} /><Submit>{start ? "Save draft" : "Create draft"}</Submit></div>
    <div className="lg:sticky lg:top-6"><p className="text-sm font-medium">Preview</p><div className="mt-1.5 rounded-xl bg-tint px-4 py-3 text-sm break-words whitespace-pre-line">{body.trim() ? fillTemplate(body, samples) : <span className="text-muted">Your message appears here.</span>}{footer && <span className="mt-2 block text-muted">{footer}</span>}</div>{kind === "marketing" && <p className="mt-2 rounded-xl border px-4 py-2 text-center text-sm font-semibold">STOP</p>}</div></ActionForm>;
}
