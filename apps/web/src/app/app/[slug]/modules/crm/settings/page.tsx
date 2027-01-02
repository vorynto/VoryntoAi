import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, PageHeader, Panel } from "@/components/ui";
import { saveRotation } from "../actions";
import { crm, getPeople, getStages } from "../data";
import { Stages } from "./stages";
export const metadata = { title: "Lead setup" };
export default async function Setup({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.manage"); const [stages, people, turns, rules] = await Promise.all([getStages(w), getPeople(w), w.db.from("lead_rotation").select("user_id").eq("tenant_id", w.tenant.id), w.db.from("lead_rules").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("is_on", true)]); const on = new Set(turns.data?.map((r) => r.user_id));
  return (
    <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="Lead setup" /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Pipeline" description="The steps a lead goes through. To remove one, move its leads out first."><Stages key={stages.map((s) => s.id + s.name).join()} slug={slug} stages={stages} /></Panel>
        <div className="grid gap-5"><Panel title="Sharing rules" description="Send certain leads to certain people, such as Chennai enquiries to one person and villa enquiries to another."><p className="mb-4 text-sm">{rules.count ? `${rules.count} ${rules.count === 1 ? "rule is" : "rules are"} on.` : "No rules yet."}</p><ButtonLink size="sm" variant="secondary" href={`/app/${slug}/modules/crm/settings/rules`}>Open sharing rules</ButtonLink></Panel>
        <Panel title="Taking turns" description="New leads that fit no rule go to these people one after another. Each person only gets leads for brands they can open."><ActionForm action={saveRotation} className="space-y-4"><input type="hidden" name="slug" value={slug} /><fieldset className="space-y-2.5"><legend className="sr-only">People</legend>{people.options.map((p) => <label key={p.value} className="flex items-center gap-2 text-sm"><input type="checkbox" name="people" value={p.value} defaultChecked={on.has(p.value)} className="size-4" />{p.label}</label>)}</fieldset><Submit size="sm">Save</Submit></ActionForm></Panel></div>
      </div></>
  );
}
