import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Field, PageHeader, Panel, TextField } from "@/components/ui";
import { Steps } from "./steps";
import { getWorkspace } from "@/lib/session";
import { saveProfile } from "../../actions";
export const metadata = { title: "Your business" };
export default async function Onboarding({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const p = (w.tenant.business_profile ?? {}) as Record<string, string>;
  const area = (name: string, label: string, hint?: string, required = false) => <Field label={label} hint={hint} htmlFor={name}><textarea id={name} name={name} rows={3} maxLength={4000} defaultValue={p[name]} required={required} className="field" /></Field>;
  const slug = <input type="hidden" name="slug" value={w.tenant.slug} />, home = `/app/${w.tenant.slug}`, save = <Submit disabled={!w.can("settings.manage")}>Save</Submit>;
  const business = <div className="grid gap-4">{area("description", "What does your business do?", undefined, true)}{area("audience", "Who do you sell to?", "Age, place, income, job: whatever describes your best customers.", true)}{area("offerings", "Products and services (optional)")}</div>;
  const brand = <div className="grid gap-4">{area("differentiators", "Why do customers choose you? (optional)")}<div className="grid gap-4 sm:grid-cols-2"><TextField label="Languages (optional)" name="languages" defaultValue={p.languages} placeholder="English, Tamil" /><TextField label="Locations you serve (optional)" name="locations" defaultValue={p.locations} /></div>{area("social_profiles", "Social media links (optional)", "One per line.")}</div>;
  const goals = <div className="grid gap-4">{area("objectives", "What should marketing achieve this year? (optional)")}<div className="grid gap-4 sm:grid-cols-2"><TextField label="Monthly marketing budget (optional)" name="monthly_budget" defaultValue={p.monthly_budget} placeholder="₹50,000" /><TextField label="Competitor websites (optional)" name="competitors" defaultValue={p.competitors} /></div></div>;
  return (
    <>
      {w.tenant.onboarding_completed_at && <PageHeader title="Your business" description="This becomes the brief that every AI agent reads before it does anything. Two answers are enough to start." />}
      {w.tenant.onboarding_completed_at ? (
      <ActionForm action={saveProfile} className="grid gap-[18px]">{slug}
        <Panel title="The essentials">{business}</Panel><Panel title="Your brand">{brand}</Panel><Panel title="Marketing goals">{goals}</Panel>
        <div className="flex items-center gap-4">{save}<Link href={home} className="text-sm font-semibold text-link">Cancel</Link></div>
      </ActionForm>) : (
      <div className="card mx-auto max-w-[620px] md:p-8!"><ActionForm action={saveProfile}>{slug}
        <Steps save={save} later={<Link href={home} className="text-sm font-semibold text-link">Do this later</Link>} steps={[{ title: "Tell us about your business", body: business }, { title: "Define your brand", body: brand }, { title: "Set marketing goals", body: goals }]} />
      </ActionForm></div>)}
    </>
  );
}
