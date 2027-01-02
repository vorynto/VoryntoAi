import Link from "next/link";
import { CopyButton } from "@/components/copy";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Notice, PageHeader, Panel, SelectField, TextField, type Tone } from "@/components/ui";
import { env } from "@/lib/env";
import { dateTime } from "@/lib/format";
import { inboundPath } from "@/lib/lead-intake";
import { deleteSource, newSourceKey, saveSource } from "../actions";
import { crm, getBrands, getPeople } from "../data";
export const metadata = { title: "Connections" };
const KINDS = { google_ads: "Google lead form", meta_ads: "Facebook and Instagram lead forms", api: "Website or another system" } as const;
const RESULTS: Record<string, [string, Tone]> = { ok: ["Lead added", "good"], same: ["Sent twice, kept once", "good"], test: ["Test arrived", "good"], limit: ["Turned away: this month’s leads are used up", "danger"], closed: ["Turned away: closed", "warn"], invalid: ["Turned away: no name, or no working phone or email", "danger"], unread: ["Meta didn’t let us read a lead", "danger"] };
const SAMPLE = `{
  "id": "your-own-number-for-this-lead",
  "name": "Asha Raman",
  "phone": "9840012345",
  "email": "asha@example.com",
  "city": "Chennai",
  "interest": "Two-bedroom flat",
  "message": "Please call after 5",
  "source": "website",
  "campaign": "Diwali offer",
  "consent": "Agreed to be contacted on our website form"
}`;
export default async function Connections({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const w = await crm(slug, "leads.manage");
  const [brands, people, sources, pages] = await Promise.all([getBrands(w), getPeople(w), w.db.from("lead_sources").select("id, kind, name, key_end, assigned_to, is_open, last_at, last_result, brands(name)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }), w.db.from("social_accounts").select("brand_id, name").eq("tenant_id", w.tenant.id).eq("kind", "meta").eq("channel", "facebook")]); if (sources.error ?? pages.error) throw new Error((sources.error ?? pages.error)!.message);
  const kinds = Object.entries(KINDS).filter(([k]) => k !== "meta_ads" || pages.data!.length);
  const own = (s: string) => <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="source" value={s} /></>;
  return (
    <><Link href={`/app/${slug}/modules/crm`} className="text-sm font-semibold text-link">Leads</Link><div className="mt-2"><PageHeader title="Connections" description="Let leads arrive by themselves from Google lead forms, your website or another system." /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">{sources.data.length ? sources.data.map((s) => { const url = `${env().NEXT_PUBLIC_SITE_URL}${inboundPath(s.kind, s.id)}`; const r = s.last_result ? RESULTS[s.last_result] : undefined; return (
          <Panel key={s.id} title={s.name} description={`${KINDS[s.kind as keyof typeof KINDS]}, ${s.brands?.name}`} action={<Badge tone={s.is_open ? "good" : "neutral"}>{s.is_open ? "Open" : "Closed"}</Badge>}>
            {s.kind === "meta_ads" ? <p className="text-sm text-muted">Every form on your Page is included. {s.last_at ? `Last lead ${dateTime(s.last_at)}.` : "Nothing has arrived yet."} {r && <Badge tone={r[1]}>{r[0]}</Badge>}</p> : <><p className="mb-1.5 text-sm font-medium">Address</p><p className="mb-3 rounded-lg bg-sunken px-3 py-2 text-sm break-all">{url}</p><CopyButton text={url} label={`Copy the address of ${s.name}`}>Copy address</CopyButton>
            <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted"><span>The key ends in <code>{s.key_end}</code>. {s.last_at ? `Last call ${dateTime(s.last_at)}.` : "Nothing has arrived yet."}</span>{r && <Badge tone={r[1]}>{r[0]}</Badge>}</p></>}
            <details className="mt-4 border-t pt-4"><summary className="text-sm font-semibold text-link">Edit</summary><ActionForm action={saveSource} className="mt-4 space-y-4">{own(s.id)}<TextField id={`name-${s.id}`} label="Name" name="name" required maxLength={80} defaultValue={s.name} /><SelectField id={`to-${s.id}`} label="Who gets these leads" name="assigned_to" defaultValue={s.assigned_to ?? ""} placeholder="Your rules, then people taking turns" options={people.options} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="open" defaultChecked={s.is_open} className="size-4" />Open for leads</label><Submit size="sm">Save</Submit></ActionForm></details>
            <div className="mt-4 flex flex-wrap items-start gap-3 border-t pt-4">{s.kind !== "meta_ads" && <ActionForm action={newSourceKey} confirm="Make a new key? The old one stops working straight away." className="min-w-0 break-all">{own(s.id)}<Submit size="sm" variant="secondary">Make a new key</Submit></ActionForm>}<ActionForm action={deleteSource} confirm={`Delete ${s.name}? Leads it brought in are kept.`}>{own(s.id)}<Submit size="sm" variant="ghost">Delete</Submit></ActionForm></div></Panel>); }) : <Panel><Empty title="No connections yet">Add one to get its address and key.</Empty></Panel>}
          <Panel title="Google lead forms"><ol className="list-decimal space-y-2 pl-5 text-sm"><li>In Google Ads, open your lead form and find the webhook settings.</li><li>Paste the address and the key from here.</li><li>Send the test data. This page then says the test arrived.</li></ol></Panel>
          <Panel title="Your website or another system" description="For whoever looks after it. Zapier and Make can send Facebook and Instagram form leads this way too."><p className="text-sm">Send a POST request to the address, with the header <code className="break-all">Authorization: Bearer YOUR-KEY</code> and this as JSON. A name is needed, and a phone number or an email address.</p><pre className="mt-3 overflow-x-auto rounded-lg bg-sunken p-4 text-xs" tabIndex={0} aria-label="Example request"><code>{SAMPLE}</code></pre><p className="mt-3 text-sm text-muted">Send the key from your server, never from a web page that visitors can read. Leave “consent” out unless the person agreed to be contacted, and write how they agreed.</p></Panel></div>
        <Panel title="New connection">{brands.length ? <ActionForm action={saveSource} className="space-y-4 break-words"><input type="hidden" name="slug" value={slug} /><SelectField id="kind-new" label="What sends the leads" name="kind" options={kinds.map(([value, label]) => ({ value, label }))} /><TextField id="name-new" label="Name" name="name" required maxLength={80} placeholder="Google form, Diwali" /><SelectField id="brand-new" label="Brand" name="brand" options={brands.map((b) => ({ value: b.id, label: b.name }))} /><SelectField id="to-new" label="Who gets these leads" name="assigned_to" defaultValue="" placeholder="Your rules, then people taking turns" options={people.options} /><Submit>Add connection</Submit></ActionForm> : <Notice>Add a brand first. Leads belong to a brand.</Notice>}</Panel>
      </div></>
  );
}
