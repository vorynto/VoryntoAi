import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Empty, Field, Panel, SelectField, TextField } from "@/components/ui";
import type { Tables } from "@/lib/database.types";
import { fromPaise } from "@/lib/leads";
import type { Workspace } from "@/lib/session";
import { CHANNELS, GOALS, type Share } from "@/lib/strategy";
import { activeBrands } from "../tasks/data";
import { saveStrategy } from "./actions";
export async function StrategyForm({ w, s, from, to }: { w: Workspace; s?: Tables<"strategies">; from?: string; to?: string }) {
  const brands = await activeBrands(w), base = `/app/${w.tenant.slug}`; if (s && !brands.some((b) => b.id === s.brand_id)) brands.push({ id: s.brand_id, name: "Its archived brand" });
  if (!brands.length) return <Panel><Empty title="Add a brand first">A strategy belongs to a brand.<div className="mt-4"><ButtonLink size="sm" href={`${base}/brands`}>Open brands</ButtonLink></div></Empty></Panel>;
  const shares = (s?.channels ?? []) as Share[], area = (name: "audience" | "message" | "notes", label: string, max: number, hint?: string) => <Field label={label} hint={hint} htmlFor={name}><textarea id={name} name={name} rows={3} maxLength={max} defaultValue={s?.[name]} className="field" /></Field>;
  return (
    <ActionForm action={saveStrategy} className="grid gap-[18px]"><input type="hidden" name="slug" value={w.tenant.slug} />{s && <><input type="hidden" name="strategy" value={s.id} /><input type="hidden" name="version" value={s.version} /></>}
      <Panel title="The goal"><div className="grid gap-4 sm:grid-cols-2"><TextField label="Name" name="name" required maxLength={120} defaultValue={s?.name} placeholder="Festival season" /><SelectField label="Brand" name="brand" required options={brands.map((b) => ({ value: b.id, label: b.name }))} defaultValue={s?.brand_id ?? brands[0]!.id} />
        <SelectField label="What you want" name="goal" options={Object.entries(GOALS).map(([value, label]) => ({ value, label }))} defaultValue={s?.goal ?? "leads"} /><div className="grid grid-cols-2 gap-4"><TextField label="Starts" name="from" type="date" required defaultValue={s?.from_day ?? from} /><TextField label="Ends" name="to" type="date" required defaultValue={s?.to_day ?? to} /></div></div></Panel>
      <Panel title="Who and what"><div className="grid gap-4">{area("audience", "Who do you want to reach?", 2000, "Where they are, what they need, and when they buy.")}{area("message", "What should they remember?", 2000, "One or two sentences that every poster, post and ad can come back to.")}{area("notes", "Notes (optional)", 4000)}</div></Panel>
      <Panel title="Targets" description="Leave anything empty that you don’t know yet."><div className="grid gap-4 sm:grid-cols-3"><TextField label="Budget in rupees" name="budget" inputMode="decimal" defaultValue={s ? fromPaise(s.budget_minor) : ""} placeholder="50,000" /><TextField label="New leads" name="leads" inputMode="numeric" defaultValue={s?.target_leads ?? ""} /><TextField label="Sales won" name="won" inputMode="numeric" defaultValue={s?.target_won ?? ""} /></div></Panel>
      <Panel title="Channels" description="Fill in only the ones you’ll use. Shares can add up to 100% or less."><ul className="grid gap-3">{Object.entries(CHANNELS).map(([k, name]) => { const c = shares.find((x) => x.channel === k); return <li key={k} className="grid grid-cols-[1fr_6rem] items-center gap-x-3 gap-y-2 border-b pb-3 last:border-0 last:pb-0 md:grid-cols-[9rem_6rem_1fr]"><span className="font-semibold">{name}</span><span className="flex items-center gap-1.5"><input aria-label={`${name}: share of the budget in percent`} name={`share_${k}`} inputMode="numeric" maxLength={3} defaultValue={c?.share ?? ""} className="field text-right" />%</span><input aria-label={`${name}: what you’ll do`} name={`plan_${k}`} maxLength={500} defaultValue={c?.plan} placeholder="What you’ll do there" className="field max-md:col-span-2" /></li>; })}</ul></Panel>
      <div className="flex items-center gap-3"><Submit>{s ? "Save" : "Create strategy"}</Submit><ButtonLink variant="ghost" href={s ? `${base}/strategy/${s.id}` : `${base}/strategy`}>Cancel</ButtonLink></div></ActionForm>
  );
}
