import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { CATEGORIES, STATES } from "@/lib/content/places";
import { getWorkspace } from "@/lib/session";
import { saveCompany } from "../../actions";
export const metadata = { title: "Settings" };
export default async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const t = w.tenant; const edit = w.can("settings.manage");
  return (<><PageHeader title="Settings" /><div className="grid gap-5"><Panel title="Company details" description="Changes apply to future invoices only."><ActionForm action={saveCompany}><input type="hidden" name="slug" value={t.slug} /><fieldset disabled={!edit} className="space-y-4"><TextField label="Company name" name="name" defaultValue={t.name} required maxLength={120} /><div className="grid gap-4 sm:grid-cols-2"><SelectField label="Business category" name="business_category" options={CATEGORIES} placeholder="Choose one" defaultValue={t.business_category ?? ""} required /><TextField label="Website" name="website" type="url" defaultValue={t.website ?? ""} /><SelectField label="State" name="state" options={STATES} placeholder="Choose one" defaultValue={t.state ?? ""} required /><TextField label="City" name="city" defaultValue={t.city ?? ""} /><TextField label="GSTIN" name="gstin" defaultValue={t.gstin ?? ""} maxLength={15} className="uppercase" /></div>{edit && <Submit>Save</Submit>}</fieldset></ActionForm></Panel>
    <Panel title="Business profile" description="Audience, goals and positioning for the AI agents." action={<Link href={`/app/${t.slug}/onboarding`} className="text-sm font-semibold text-link">Edit</Link>}><p className="text-sm text-muted">{(t.business_profile as { description?: string })?.description || "Not filled in yet."}</p></Panel></div></>);
}
