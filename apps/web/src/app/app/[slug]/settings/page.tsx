import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { StepRule } from "@/components/step-rule";
import { CATEGORIES, STATES } from "@/lib/content/places";
import { stepDone } from "@/lib/second-step";
import { getWorkspace } from "@/lib/session";
import { saveCompany, saveStepRule } from "../../actions";
import { saveAiSettings } from "../modules/poster_design/actions";
import { aiStatus } from "../modules/poster_design/brief";
export const metadata = { title: "Settings" };
export default async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const t = w.tenant; const edit = w.can("settings.manage"); const ai = await aiStatus(w);
  return (<><PageHeader title="Settings" /><div className="grid gap-5"><Panel title="Company details" description="Changes apply to future invoices only."><ActionForm action={saveCompany}><input type="hidden" name="slug" value={t.slug} /><fieldset disabled={!edit} className="space-y-4"><TextField label="Company name" name="name" defaultValue={t.name} required maxLength={120} /><div className="grid gap-4 sm:grid-cols-2"><SelectField label="Business category" name="business_category" options={CATEGORIES} placeholder="Choose one" defaultValue={t.business_category ?? ""} required /><TextField label="Website" name="website" type="url" defaultValue={t.website ?? ""} /><SelectField label="State" name="state" options={STATES} placeholder="Choose one" defaultValue={t.state ?? ""} required /><TextField label="City" name="city" defaultValue={t.city ?? ""} /><TextField label="GSTIN" name="gstin" defaultValue={t.gstin ?? ""} maxLength={15} className="uppercase" /></div>{edit && <Submit>Save</Submit>}</fieldset></ActionForm></Panel>
    <Panel title="Business profile" description="Audience, goals and positioning for the AI agents." action={<Link href={`/app/${t.slug}/onboarding`} className="text-sm font-semibold text-link">Edit</Link>}><p className="text-sm text-muted">{(t.business_profile as { description?: string })?.description || "Not filled in yet."}</p></Panel>
    {edit && <StepRule done={await stepDone(w.db)} action={saveStepRule} on={t.require_second_step} slug={t.slug} label="Everyone in this workspace needs it" hint="Anyone without it is asked to set it up the next time they open the workspace." />}
    <div id="ai"><Panel title="AI and your data" description="Your data is never used to train shared models."><ActionForm action={saveAiSettings}><input type="hidden" name="slug" value={t.slug} /><fieldset disabled={!edit}><label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="allow_external" defaultChecked={ai.allow_external} className="mt-0.5 size-4" /><span className="font-medium">Allow outside AI providers<span className="mt-1 block max-w-prose font-normal text-muted">When a poster or caption is written, its description, offer, date, place and your brand’s profile are sent to a provider such as Anthropic or OpenAI to write the copy. Phone numbers, websites, logos and photos aren’t sent. When this is off, only models on our own servers are used, or your own words.</span></span></label>{edit && <div className="mt-4"><Submit size="sm">Save</Submit></div>}</fieldset></ActionForm></Panel></div></div></>);
}
