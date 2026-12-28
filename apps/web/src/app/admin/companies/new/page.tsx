import { ActionForm, Submit } from "@/components/form";
import { PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { CATEGORIES, STATES } from "@/lib/content/places";
import { requireStaff } from "@/lib/session";
import { createCompany } from "../../actions";
import { SubscriptionFields } from "../subscription-fields";
export const metadata = { title: "Create company" };
export default async function NewCompany() {
  const { db } = await requireStaff("companies.manage"); const { data: plans } = await db.from("plans").select("name, current_version_id, visibility").eq("status", "active").order("display_order"); const end = new Date(); end.setFullYear(end.getFullYear() + 1);
  return (<><PageHeader title="Create company" description="The owner gets an email invitation. The workspace is ready immediately." /><ActionForm action={createCompany} className="space-y-5">
    <Panel title="Company"><div className="grid gap-4 sm:grid-cols-2"><TextField label="Company name" name="name" required maxLength={120} /><TextField label="Owner’s email" name="owner_email" type="email" required /><SelectField label="Business category" name="business_category" options={CATEGORIES} placeholder="Choose one" defaultValue="" /><SelectField label="State" name="state" options={STATES} placeholder="Choose one" defaultValue="" /><TextField label="City" name="city" /><TextField label="GSTIN" name="gstin" maxLength={15} className="uppercase" /></div></Panel>
    <Panel title="Subscription"><div className="space-y-4"><SubscriptionFields plans={plans ?? []} end={end.toISOString().slice(0, 10)} /></div></Panel><Submit>Create company</Submit></ActionForm></>);
}
