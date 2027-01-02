import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { CopyButton } from "@/components/copy";
import { Badge, Empty, Field, Notice, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { env } from "@/lib/env";
import { number } from "@/lib/format";
import { saveForm } from "../actions";
import { crm, getBrands, getPeople } from "../data";
export const metadata = { title: "Enquiry forms" };
type Form = { id: string; title: string; intro: string; options: string[]; thanks: string; assigned_to: string | null; is_open: boolean };
export default async function Forms({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.manage");
  const [brands, people, forms, turns] = await Promise.all([getBrands(w), getPeople(w), w.db.from("lead_forms").select("*, brands(name), leads(count)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }), w.db.from("lead_rotation").select("user_id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id)]);
  if (forms.error) throw new Error(forms.error.message); const quota = w.feature("leads");
  const fields = (f?: Form) => { const k = f?.id ?? "new"; return (
    <><input type="hidden" name="slug" value={slug} />{f ? <input type="hidden" name="form" value={f.id} /> : <SelectField label="Brand" id="brand-new" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} />}
      <TextField id={`title-${k}`} label="Heading" name="title" required maxLength={120} defaultValue={f?.title} placeholder="Book a site visit" />
      <Field label="Introduction (optional)" htmlFor={`intro-${k}`}><textarea id={`intro-${k}`} name="intro" rows={2} maxLength={600} defaultValue={f?.intro} className="field" /></Field>
      <Field label="Choices for “What are you interested in?”" hint="One on each line. Leave empty to let people type." htmlFor={`options-${k}`}><textarea id={`options-${k}`} name="options" rows={3} defaultValue={f?.options.join("\n")} aria-describedby={`options-${k}-hint`} className="field" /></Field>
      <TextField id={`thanks-${k}`} label="Message after sending (optional)" name="thanks" maxLength={300} defaultValue={f?.thanks} placeholder="Thank you. We’ll call you soon." />
      <SelectField id={`to-${k}`} label="Who gets these leads" name="assigned_to" defaultValue={f?.assigned_to ?? ""} placeholder="Your rules, then people taking turns" options={people.options} />
      {f && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="open" defaultChecked={f.is_open} className="size-4" />Open for enquiries</label>}</>); };
  return (
    <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="Enquiry forms" description="Each form has its own page. Share the link on WhatsApp, in your Instagram bio, in an ad or behind a QR code." /></div>
      <div className="mb-5 space-y-3 empty:hidden">{quota && !quota.can_consume && <Notice tone="danger" title="Your forms are closed">{quota.state === "limit_reached" ? "You’ve used every new lead in your plan this month, so visitors are asked to contact you another way." : "Your subscription doesn’t currently allow new leads."}</Notice>}{!turns.count && <Notice tone="warn">Nobody is taking turns yet, so leads without a chosen person have no owner. <Link href={`/app/${slug}/modules/crm/settings`} className="font-semibold underline">Choose who takes turns</Link></Notice>}</div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">{forms.data.length ? forms.data.map((f) => { const url = `${env().NEXT_PUBLIC_SITE_URL}/f/${f.token}`; return (
          <Panel key={f.id} title={f.title} description={`${f.brands?.name}, ${number(f.leads[0]?.count ?? 0)} leads`} action={<Badge tone={f.is_open ? "good" : "neutral"}>{f.is_open ? "Open" : "Closed"}</Badge>}><p className="mb-3 rounded-lg bg-sunken px-3 py-2 text-sm break-all">{url}</p><div className="flex flex-wrap items-center gap-3"><CopyButton text={url} label={`Copy the link to ${f.title}`}>Copy link</CopyButton><a href={url} target="_blank" rel="noreferrer noopener" className="text-sm font-semibold text-link">Open the form</a></div>
            <details className="mt-4 border-t pt-4"><summary className="text-sm font-semibold text-link">Edit</summary><ActionForm action={saveForm} className="mt-4 space-y-4">{fields(f)}<Submit size="sm">Save form</Submit></ActionForm></details></Panel>); }) : <Panel><Empty title="No forms yet">Make one and share its link.</Empty></Panel>}
          <p className="text-sm text-muted">To see which ad or post brought someone, add <code className="break-all">?utm_campaign=diwali-offer</code> to the end of a link. It shows as the lead’s campaign.</p></div>
        <Panel title="New form">{brands.length ? <ActionForm action={saveForm} resetOnOk className="space-y-4">{fields()}<Submit>Create form</Submit></ActionForm> : <p className="text-sm text-muted">Add a brand first. Leads belong to a brand.</p>}</Panel>
      </div></>
  );
}
