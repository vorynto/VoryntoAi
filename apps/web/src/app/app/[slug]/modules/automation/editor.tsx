"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Badge, Button, Field, Notice, Panel, SelectField, TextField } from "@/components/ui";
import { CONDITIONS, type Config, DAYS, type Draft, newStep, type Outcome, skipped, split, type Step, STEPS, stepsFor, type StepType, TRIGGERS, UNITS } from "@/lib/automations";
import { fromPaise, toPaise } from "@/lib/leads";
import { PRIORITY } from "@/lib/tasks";
import { saveAutomation } from "./actions";
import type { Choices } from "./data";
type Keyed = Step & { key: number };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

function Minutes({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: unknown; onChange: (m: number | "") => void }) {
  const [first] = useState(() => split(value)); const [n, setN] = useState(first[0]), [u, setU] = useState(first[1]); const set = (a: string, b: string) => { setN(a); setU(b); onChange(/^\d{1,5}$/.test(a) ? Number(a) * Number(b) : ""); };
  return <Field label={label} hint={hint} htmlFor={id}><div className="flex max-w-xs gap-2"><input id={id} inputMode="numeric" value={n} onChange={(e) => set(e.target.value, u)} className="field w-24" /><select aria-label={`${label}, unit`} value={u} onChange={(e) => set(n, e.target.value)} className="field">{options(UNITS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div></Field>;
}
function Amount({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [t, setT] = useState(() => (/^\d+$/.test(value) ? fromPaise(Number(value)) : "")); return <TextField id={id} name={id} label="Amount in ₹" inputMode="decimal" value={t} onChange={(e) => { setT(e.target.value); onChange(toPaise(e.target.value) ?? ""); }} />;
}
function StepFields({ s, id, trigger, c, set }: { s: Step; id: string; trigger: string; c: Choices; set: (v: Record<string, unknown>) => void }) {
  const text = (label: string, max: number, long?: boolean) => long ? <Field label={label} htmlFor={`${id}-text`}><textarea id={`${id}-text`} rows={3} maxLength={max} value={String(s.text)} onChange={(e) => set({ text: e.target.value })} className="field" /></Field> : <TextField id={`${id}-text`} name={`${id}-text`} label={label} maxLength={max} value={String(s.text)} onChange={(e) => set({ text: e.target.value })} />;
  const who = (label: string, extra: { value: string; label: string }[], people: { value: string; label: string }[]) => <SelectField id={`${id}-to`} name={`${id}-to`} label={label} value={String(s.to)} onChange={(e) => set({ to: e.target.value })} options={[...(extra.some((x) => x.value === s.to) || people.some((x) => x.value === s.to) ? [] : [{ value: String(s.to), label: "Choose someone" }]), ...extra, ...people]} />;
  const owner = trigger === "schedule" ? [] : [{ value: "owner", label: "The lead’s owner" }];
  switch (s.type as StepType) {
    case "assign": return <><div className="max-w-sm">{who("Give it to", [{ value: "rotation", label: "The next person in the rotation" }], c.holders)}</div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(s.unowned)} onChange={(e) => set({ unowned: e.target.checked })} className="size-4" />Only when the lead has no owner</label></>;
    case "stage": return <div className="max-w-sm"><SelectField id={`${id}-stage`} name={`${id}-stage`} label="Stage" placeholder="Choose a stage" value={String(s.stage)} onChange={(e) => set({ stage: e.target.value })} options={c.stages} /></div>;
    case "follow_up": return <><Minutes id={`${id}-min`} label="After" hint="The lead’s owner is told when it’s due." value={s.minutes} onChange={(minutes) => set({ minutes })} />{text("What to do (optional)", 300)}</>;
    case "note": return text("Note", 2000, true);
    case "task": return <>{text("What needs doing", 160)}<div className="grid gap-4 sm:grid-cols-3">{who("Who does it", [{ value: "", label: "Nobody yet" }, ...owner], c.people)}<TextField id={`${id}-days`} name={`${id}-days`} label="Due in days" hint="0 is the same day." inputMode="numeric" value={String(s.days)} onChange={(e) => set({ days: e.target.value })} /><SelectField id={`${id}-pri`} name={`${id}-pri`} label="Priority" value={String(s.priority)} onChange={(e) => set({ priority: e.target.value })} options={options(PRIORITY)} /></div></>;
    case "notify": return <><div className="max-w-sm">{who("Who", owner, c.people)}</div>{text("Message", 300)}</>;
    case "wait": return <Minutes id={`${id}-min`} label="For" hint="From 5 minutes to 60 days. Waits can run up to 5 minutes over." value={s.minutes} onChange={(minutes) => set({ minutes })} />;
    case "only_if": { const f = CONDITIONS[String(s.field)]!; const first = (k: string) => { const n = CONDITIONS[k]!; return { field: k, op: Object.keys(n.ops)[0]!, value: n.values ? Object.keys(n.values)[0]! : "" }; };
      return <div className="grid gap-4 sm:grid-cols-3"><SelectField id={`${id}-field`} name={`${id}-field`} label="Check" value={String(s.field)} onChange={(e) => set(first(e.target.value))} options={Object.entries(CONDITIONS).map(([value, x]) => ({ value, label: x.label }))} /><SelectField id={`${id}-op`} name={`${id}-op`} label={f.kind === "none" ? "Answer" : "How"} value={String(s.op)} onChange={(e) => set({ op: e.target.value })} options={options(f.ops)} />
        {f.kind === "money" ? <Amount id={`${id}-value`} value={String(s.value)} onChange={(value) => set({ value })} /> : f.kind === "none" ? null : f.values || f.kind === "stage" ? <SelectField id={`${id}-value`} name={`${id}-value`} label="Value" placeholder={f.kind === "stage" ? "Choose a stage" : undefined} value={String(s.value)} onChange={(e) => set({ value: e.target.value })} options={f.values ? options(f.values) : c.stages} /> : <TextField id={`${id}-value`} name={`${id}-value`} label="Value" maxLength={200} value={String(s.value)} onChange={(e) => set({ value: e.target.value })} />}</div>; }
  }
}

export function Editor({ slug, at, draft, isOn, crm, choices: c }: { slug: string; at: { id: string; version: number } | null; draft: Draft; isOn: boolean; crm: boolean; choices: Choices }) {
  const router = useRouter(); const [busy, start] = useTransition(); const next = useRef(draft.steps.length);
  const [now, setNow] = useState(at), [name, setName] = useState(draft.name), [brand, setBrand] = useState(draft.brand ?? ""), [trigger, setTrigger] = useState(draft.trigger), [config, setConfig] = useState<Config>(draft.config);
  const [steps, setSteps] = useState<Keyed[]>(() => draft.steps.map((s, key) => ({ ...s, key }))); const [say, setSay] = useState<{ error?: string; ok?: string }>({}), [test, setTest] = useState<Outcome[] | null>(null), [lead, setLead] = useState(""), [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [dirty]);
  const touch = () => { setDirty(true); setSay({}); setTest(null); }; const conf = (v: Config) => { setConfig(v); touch(); }; const change = (key: number, v: Record<string, unknown>) => { setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...v } : s))); touch(); };
  const pick = (t: string) => { setTrigger(t); conf(t === "lead_stage" ? { stage: "" } : t === "lead_waiting" ? { hours: 4 } : t === "schedule" ? { days: [1, 2, 3, 4, 5], time: "09:30" } : {}); }; const allowed = stepsFor(trigger); const move = (i: number, by: number) => { setSteps((all) => { const x = [...all]; [x[i], x[i + by]] = [x[i + by]!, x[i]!]; return x; }); touch(); };
  const fits = c.leads.filter((l) => !brand || l.brand_id === brand); const chosen = fits.some((l) => l.id === lead) ? lead : (fits[0]?.id ?? "");
  const save = (then: "on" | "test" | null) => start(async () => {
    setSay({}); setTest(null); const r = await saveAutomation(slug, now, { name, brand: brand || null, trigger, config, steps: steps.map((s) => ({ ...s, key: undefined })) }, then, trigger === "schedule" ? null : chosen);
    if (r.id) { setDirty(false); setNow({ id: r.id, version: r.version! }); if (!at) window.history.replaceState(null, "", `/app/${slug}/modules/automation/${r.id}`); }
    if (r.error !== undefined) return setSay({ error: r.error }); if (r.test) return setTest(r.test);
    setSay({ ok: then === "on" ? (isOn ? "Saved. The new steps are live." : "It’s on.") : isOn ? "Saved. The live steps haven’t changed yet." : "Saved. It isn’t running." }); if (!at) router.replace(`/app/${slug}/modules/automation/${r.id}`); else router.refresh();
  });
  return (
    <div className="grid gap-5">
      <Panel title="When"><div className="grid gap-4 sm:grid-cols-2">
        <TextField id="a-name" name="a-name" label="Name" maxLength={120} value={name} onChange={(e) => { setName(e.target.value); touch(); }} />
        <SelectField id="a-brand" name="a-brand" label="Brand" placeholder="Every brand" value={brand} onChange={(e) => { setBrand(e.target.value); touch(); }} options={c.brands} />
        <SelectField id="a-when" name="a-when" label="Starts when" value={trigger} onChange={(e) => pick(e.target.value)} options={options(TRIGGERS).filter((o) => crm || o.value === "schedule" || o.value === trigger)} hint={trigger === "lead_created" ? "Leads added by hand and from forms. Imported lists are left out." : undefined} />
        {trigger === "lead_stage" && <SelectField id="a-stage" name="a-stage" label="Which stage" placeholder="Any stage" value={config.stage ?? ""} onChange={(e) => conf({ stage: e.target.value })} options={c.stages} />}
        {trigger === "lead_waiting" && <TextField id="a-hours" name="a-hours" label="For how many hours" inputMode="numeric" value={String(config.hours ?? "")} onChange={(e) => conf({ hours: e.target.value })} hint="Up to 720. Only counts leads that arrive after you turn this on." />}
        {trigger === "schedule" && <TextField id="a-time" name="a-time" label="Time" type="time" value={config.time ?? ""} onChange={(e) => conf({ ...config, time: e.target.value })} hint="India time." />}
      </div>{trigger === "schedule" && <fieldset className="mt-4"><legend className="text-sm font-medium">Days</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={config.days?.includes(i + 1) ?? false} onChange={(e) => conf({ ...config, days: e.target.checked ? [...(config.days ?? []), i + 1].sort() : (config.days ?? []).filter((x) => x !== i + 1) })} />{d}</label>)}</div></fieldset>}</Panel>
      <Panel title="Then do these steps, in order">
        {steps.length > 0 && <ol className="mb-5 space-y-4">{steps.map((s, i) => { const id = `s${s.key}`, title = STEPS[s.type as StepType]; return (
          <li key={s.key} aria-label={`Step ${i + 1}: ${title}`} className="rounded-lg border p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{i + 1}. {title}</h3><div className="flex">{i > 0 && <Button size="sm" variant="ghost" aria-label={`Move step ${i + 1} up`} onClick={() => move(i, -1)}>Up</Button>}{i < steps.length - 1 && <Button size="sm" variant="ghost" aria-label={`Move step ${i + 1} down`} onClick={() => move(i, 1)}>Down</Button>}<Button size="sm" variant="ghost" aria-label={`Remove step ${i + 1}`} onClick={() => { setSteps((all) => all.filter((x) => x.key !== s.key)); touch(); }}>Remove</Button></div></div>
            <div className="space-y-4">{allowed.includes(s.type as StepType) ? <StepFields s={s} id={id} trigger={trigger} c={c} set={(v) => change(s.key, v)} /> : <p className="text-sm text-danger">This step needs a lead, and a timed automation has none. Remove it.</p>}</div></li>); })}</ol>}
        {steps.length < 20 && <div className="max-w-sm"><SelectField id="a-add" name="a-add" label="Add a step" placeholder="Choose what to do" value="" onChange={(e) => { if (!e.target.value) return; setSteps((all) => [...all, { ...newStep(e.target.value as StepType), ...(e.target.value === "notify" && trigger === "schedule" && { to: "" }), key: next.current++ }]); touch(); }} options={allowed.map((value) => ({ value, label: STEPS[value] }))} /></div>}
      </Panel>
      <Panel title="Try it" description="Shows what each step would do. Nothing changes and nobody is told.">
        {trigger !== "schedule" && fits.length === 0 ? <p className="text-sm text-muted">Add a lead first, then you can try it on them.</p> : <div className="flex flex-wrap items-end gap-3">{trigger !== "schedule" && <div className="w-full max-w-xs"><SelectField id="a-lead" name="a-lead" label="On this lead" value={chosen} onChange={(e) => setLead(e.target.value)} options={fits.map((l) => ({ value: l.id, label: l.name }))} /></div>}<Button variant="secondary" disabled={busy} onClick={() => save("test")}>Save and try it</Button></div>}
        {test && <ol aria-label="What would happen" className="mt-5 space-y-3 border-t pt-5 text-sm">{test.map((o, i) => <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><span className="font-medium">{i + 1}. {STEPS[o.type as StepType]}</span><Badge tone={o.result === "ok" || o.result === "wait" ? "good" : o.result === "failed" ? "danger" : "neutral"}>{{ ok: o.type === "only_if" ? "Carries on" : "Would do this", wait: "Would wait", skip: "Would skip", stop: "Would stop here", failed: "Would fail" }[o.result]}</Badge>{(o.result === "skip" || o.result === "failed") && <span className="text-muted">{o.result === "skip" ? skipped(o.why) : o.why}</span>}</li>)}</ol>}
      </Panel>
      <div className="space-y-3">{say.error && <Notice tone="danger">{say.error}</Notice>}{say.ok && <Notice>{say.ok}</Notice>}<div className="flex flex-wrap gap-3"><Button disabled={busy} onClick={() => save("on")}>{busy ? "Working…" : isOn ? "Save and make live" : "Save and turn on"}</Button><Button variant="secondary" disabled={busy} onClick={() => save(null)}>{isOn ? "Save for later" : "Save without turning on"}</Button></div></div>
    </div>
  );
}
