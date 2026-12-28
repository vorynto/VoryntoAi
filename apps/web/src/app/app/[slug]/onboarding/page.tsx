import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Field, PageHeader, Panel, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { saveProfile } from "../../actions";
export const metadata = { title: "Your business" };
export default async function Onboarding({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const p = (w.tenant.business_profile ?? {}) as Record<string, string>;
  const area = (name: string, label: string, hint?: string, required = false) => <Field label={label} hint={hint} htmlFor={name}><textarea id={name} name={name} rows={3} maxLength={4000} defaultValue={p[name]} required={required} className="field" /></Field>;
  return (
    <>
      <PageHeader title={w.tenant.onboarding_completed_at ? "Your business" : `Welcome to ${w.tenant.name}`} description="This becomes the brief that every AI agent reads before it does anything. Two answers are enough to start." />
      <ActionForm action={saveProfile} className="space-y-5"><input type="hidden" name="slug" value={w.tenant.slug} />
        <Panel title="The essentials"><div className="space-y-4">{area("description", "What does your business do?", undefined, true)}{area("audience", "Who do you sell to?", "Age, place, income, job: whatever describes your best customers.", true)}</div></Panel>
        <Panel title="More detail" description="Optional. You can come back to this."><div className="space-y-4">{area("offerings", "Products and services")}{area("differentiators", "Why do customers choose you?")}{area("objectives", "What should marketing achieve this year?")}
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Locations you serve" name="locations" defaultValue={p.locations} /><TextField label="Monthly marketing budget" name="monthly_budget" defaultValue={p.monthly_budget} placeholder="₹50,000" /><TextField label="Languages" name="languages" defaultValue={p.languages} placeholder="English, Tamil" /><TextField label="Competitor websites" name="competitors" defaultValue={p.competitors} /></div>{area("social_profiles", "Social media links", "One per line.")}</div></Panel>
        <div className="flex items-center gap-4"><Submit disabled={!w.can("settings.manage")}>Save</Submit><Link href={`/app/${w.tenant.slug}`} className="text-sm font-semibold text-link">{w.tenant.onboarding_completed_at ? "Cancel" : "Do this later"}</Link></div>
      </ActionForm>
    </>
  );
}
