import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Field, Notice, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { label, SOURCES } from "@/lib/leads";
import { deleteRule, moveRule, saveRule, tryRules } from "../../actions";
import { crm, getBrands, getPeople } from "../../data";
export const metadata = { title: "Sharing rules" };
type Rule = { id: string; name: string; brand_id: string | null; sources: string[]; cities: string[]; interests: string[]; campaigns: string[]; is_on: boolean; last_used_at: string | null; lead_rule_people: { user_id: string }[] };
const any = (l: string[]) => (l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} or ${l.at(-1)}`);
export default async function Rules({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.manage");
  const [brands, people, rules, turns] = await Promise.all([getBrands(w), getPeople(w), w.db.from("lead_rules").select("*, lead_rule_people(user_id)").eq("tenant_id", w.tenant.id).order("position").order("created_at"), w.db.from("lead_rotation").select("user_id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id)]); if (rules.error) throw new Error(rules.error.message); const list: Rule[] = rules.data;
  const brand = (id: string | null) => brands.find((b) => b.id === id)?.name ?? "a brand that’s archived"; const brandOptions = brands.map((b) => ({ value: b.id, label: b.name }));
  const fits = (r: Rule) => [r.brand_id && `for ${brand(r.brand_id)}`, r.sources.length && `came from ${any(r.sources.map((s) => label(SOURCES, s)))}`, r.cities.length && `in ${any(r.cities)}`, r.interests.length && `interested in ${any(r.interests)}`, r.campaigns.length && `from the campaign ${any(r.campaigns)}`].filter(Boolean).join(", and ");
  const lines = (k: string, name: string, title: string, hint: string, v?: string[]) => <Field label={title} hint={hint} htmlFor={`${name}-${k}`}><textarea id={`${name}-${k}`} name={name} rows={2} defaultValue={v?.join("\n")} aria-describedby={`${name}-${k}-hint`} className="field" /></Field>;
  const fields = (r?: Rule) => { const k = r?.id ?? "new", on = new Set(r?.lead_rule_people.map((p) => p.user_id)); return (
    <><input type="hidden" name="slug" value={slug} />{r && <input type="hidden" name="rule" value={r.id} />}
      <TextField id={`name-${k}`} label="Name" name="name" required maxLength={80} defaultValue={r?.name} placeholder="Chennai enquiries" />
      <p className="text-sm text-muted">Fill in what matters and leave the rest empty. A lead has to fit everything you fill in.</p>
      {lines(k, "cities", "Cities", "One on each line. Any of them fits.", r?.cities)}{lines(k, "interests", "Words in what they’re interested in", "One on each line, such as “villa” or “2 BHK”.", r?.interests)}{lines(k, "campaigns", "Words in the campaign", "One on each line, such as “diwali”.", r?.campaigns)}
      <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Came from</legend><div className="grid gap-2 sm:grid-cols-2">{Object.entries(SOURCES).map(([v, l]) => <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" name="sources" value={v} defaultChecked={r?.sources.includes(v)} className="size-4" />{l}</label>)}</div></fieldset>
      <SelectField id={`brand-${k}`} label="Brand" name="brand" defaultValue={r?.brand_id ?? ""} placeholder="Any brand" options={r?.brand_id && !brands.some((b) => b.id === r.brand_id) ? [...brandOptions, { value: r.brand_id, label: "An archived brand" }] : brandOptions} />
      <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Give these leads to</legend>{people.options.map((p) => <label key={p.value} className="flex items-center gap-2 text-sm"><input type="checkbox" name="people" value={p.value} defaultChecked={on.has(p.value)} className="size-4" />{p.label}</label>)}<p className="text-sm text-muted">Choose more than one and they take turns.</p></fieldset>
      {r && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="on" defaultChecked={r.is_on} className="size-4" />Use this rule</label>}</>); };
  return (
    <><Link href={`/app/${slug}/modules/crm/settings`} className="text-sm font-semibold text-link">Lead setup</Link><div className="mt-2"><PageHeader title="Sharing rules" description="Decide who gets a new lead by where they live, what they want or where they came from. Rules are read from the top, and the first one that fits is used." /></div>
      <div className="mb-5 space-y-3 empty:hidden">{!turns.count && <Notice tone="warn">Nobody is taking turns, so a lead that fits no rule has no owner. <Link href={`/app/${slug}/modules/crm/settings`} className="font-semibold underline">Choose who takes turns</Link></Notice>}</div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">{list.length ? <ol className="grid gap-5">{list.map((r, i) => { const names = r.lead_rule_people.map((p) => people.name(p.user_id)).sort(); const held = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="rule" value={r.id} /></>; return <li key={r.id}>
          <Panel title={`${i + 1}. ${r.name}`} action={<Badge tone={r.is_on ? "good" : "neutral"}>{r.is_on ? "On" : "Off"}</Badge>}>
            <p className="text-sm break-words">Leads {fits(r)} go to <strong className="font-semibold">{names.length ? any(names).replace(/ or ([^,]*)$/, " and $1") : "nobody"}</strong>{names.length > 1 ? ", in turn" : ""}.</p>
            <p className="mt-1 text-sm text-muted">{r.last_used_at ? `Last used ${dateTime(r.last_used_at)}` : "Not used yet"}</p>
            <div className="mt-4 flex flex-wrap gap-2">{i > 0 && <ActionForm action={moveRule}>{held}<input type="hidden" name="up" value="yes" /><Submit size="sm" variant="secondary" aria-label={`Move ${r.name} up`}>Move up</Submit></ActionForm>}{i < list.length - 1 && <ActionForm action={moveRule}>{held}<input type="hidden" name="up" value="no" /><Submit size="sm" variant="secondary" aria-label={`Move ${r.name} down`}>Move down</Submit></ActionForm>}<ActionForm action={deleteRule} confirm="Delete this rule? Leads it has already given out stay where they are.">{held}<Submit size="sm" variant="ghost" aria-label={`Delete ${r.name}`}>Delete</Submit></ActionForm></div>
            <details className="mt-4 border-t pt-4"><summary className="text-sm font-semibold text-link">Edit</summary><ActionForm action={saveRule} className="mt-4 space-y-4">{fields(r)}<Submit size="sm">Save rule</Submit></ActionForm></details>
          </Panel></li>; })}</ol> : <Panel><Empty title="No rules yet">{turns.count ? "New leads go to the people taking turns." : "New leads have no owner."} Add a rule to send some of them to certain people.</Empty></Panel>}
          <p className="text-sm text-muted">Rules are used for enquiry forms, connections, ads, WhatsApp chats and imports you share out. A person chosen on a form or connection comes first. Leads you already have don’t move.</p></div>
        <div className="grid gap-5"><Panel title="New rule"><ActionForm action={saveRule} resetOnOk className="space-y-4">{fields()}<Submit>Add rule</Submit></ActionForm></Panel>
          {brands.length > 0 && <Panel title="Try your rules" description="See who would get a lead. Nothing is saved."><ActionForm action={tryRules} className="space-y-4"><input type="hidden" name="slug" value={slug} /><SelectField id="try-brand" label="Brand" name="brand" options={brandOptions} /><SelectField id="try-source" label="Came from" name="source" options={Object.entries(SOURCES).map(([value, l]) => ({ value, label: l }))} /><TextField id="try-city" label="City" name="city" maxLength={120} /><TextField id="try-interest" label="Interested in" name="interest" maxLength={200} /><TextField id="try-campaign" label="Campaign" name="campaign" maxLength={120} /><Submit size="sm" variant="secondary">See who gets it</Submit></ActionForm></Panel>}</div>
      </div></>
  );
}
