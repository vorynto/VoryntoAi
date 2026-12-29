import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Empty, Field, PageHeader, Panel, SelectField } from "@/components/ui";
import { createLead } from "../actions";
import { crm, getBrands, getPeople } from "../data";
import { LeadFields } from "../lead-fields";
export const metadata = { title: "New lead" };
export default async function NewLead({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.edit"); const [brands, people] = await Promise.all([getBrands(w), getPeople(w)]);
  return (
    <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="New lead" description="A name and a phone number are enough to start." /></div>
      {!brands.length ? <Panel><Empty title="Add a brand first">Leads belong to a brand.<div className="mt-4"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></div></Empty></Panel> :
        <Panel><ActionForm action={createLead} className="space-y-5"><input type="hidden" name="slug" value={slug} />
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} />{w.can("leads.manage") && <SelectField label="Who follows up" name="assigned_to" defaultValue={w.user.id} options={people.options} />}</div>
          <LeadFields /><Field label="Note (optional)" htmlFor="note"><textarea id="note" name="note" rows={3} maxLength={2000} className="field" /></Field><Submit pendingLabel="Saving…">Add lead</Submit>
        </ActionForm></Panel>}</>
  );
}
