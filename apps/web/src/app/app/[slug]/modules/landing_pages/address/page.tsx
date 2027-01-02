import Link from "next/link";
import { CopyButton } from "@/components/copy";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, Meter, Notice, PageHeader, Panel, SelectField, TextField, type Tone } from "@/components/ui";
import { dateTime, number } from "@/lib/format";
import { proof, RECORD, target } from "@/lib/page-address";
import { addAddress, checkAddress, removeAddress, setFirstPage } from "../actions";
import { builder } from "../data";
export const metadata = { title: "Your own web address" };
const STATE: Record<string, [string, Tone]> = { waiting: ["Waiting for your records", "warn"], proven: ["We’re connecting it", "neutral"], on: ["Connected", "good"], stopped: ["Stopped by our team", "danger"], lost: ["No longer yours", "danger"] };
export default async function Address({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await builder(slug), f = w.feature("custom_domains");
  const [domains, pages, brands] = await Promise.all([w.db.from("page_domains").select("*, brands(name)").eq("tenant_id", w.tenant.id).neq("status", "removed").order("created_at"), w.db.from("landing_pages").select("id, name, brand_id, published_version_id, blocked_at").eq("tenant_id", w.tenant.id).order("name").limit(1000), w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name")]);
  const bad = [domains, pages, brands].find((r) => r.error); if (bad) throw new Error(bad.error!.message); const mine = brands.data!.filter((b) => pages.data!.some((p) => p.brand_id === b.id));
  const options = (brand: string) => [{ value: "", label: "No first page" }, ...pages.data!.filter((p) => p.brand_id === brand).map((p) => ({ value: p.id, label: `${p.name}${p.published_version_id && !p.blocked_at ? "" : " (not live)"}` }))];
  const record = (type: string, name: string, value: string) => <div className="rounded-lg border p-3 text-sm"><dl className="grid gap-2 sm:grid-cols-[4.5rem_1fr]"><dt className="text-muted">Type</dt><dd className="font-semibold">{type}</dd><dt className="text-muted">Name</dt><dd className="flex flex-wrap items-center gap-2"><code className="break-all">{name}</code><CopyButton text={name} label={`Copy the ${type} name`}>Copy</CopyButton></dd><dt className="text-muted">Value</dt><dd className="flex flex-wrap items-center gap-2"><code className="break-all">{value}</code><CopyButton text={value} label={`Copy the ${type} value`}>Copy</CopyButton></dd></dl></div>;
  return (
    <><Link href={`/app/${slug}/modules/landing_pages`} className="text-sm font-semibold text-link">All landing pages</Link>
      <div className="mt-2"><PageHeader title="Your own web address" description="Show your landing pages at a name you own, such as offers.yourshop.com." /></div>
      {!f?.has_access && <div className="mb-5"><Notice title="Your plan doesn’t include this">{domains.data!.length ? "Your addresses are kept, but they don’t show your pages. The links on our site still work." : "Your landing pages work at their links on our site."}{w.can("billing.manage") && <> <Link href={`/app/${slug}/billing`} className="font-semibold underline">See plans</Link></>}</Notice></div>}
      {f?.has_access && !f.is_unlimited && <div className="mb-5 max-w-xs text-sm"><p className="mb-1.5 flex justify-between"><span>Web addresses</span><span className="tabular-nums">{number(f.consumed)} of {number(f.limit_value ?? 0)}</span></p><Meter used={f.consumed} limit={f.limit_value ?? 0} label="Web addresses" /></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid gap-5">{domains.data!.length ? domains.data!.map((d) => { const [label, tone] = STATE[d.status]!, hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="domain" value={d.id} /></>; return (
          <Panel key={d.id} title={d.host} description={d.brands?.name} action={<Badge tone={tone}>{label}</Badge>}>
            {(d.status === "waiting" || d.status === "lost") && <div className="space-y-4">{d.status === "lost" && <Notice tone="warn">Someone else proved that this name is theirs. If it is still yours, add the records again and check.</Notice>}
              <p className="text-sm">Add these two records where you bought the name. Look for “DNS settings” there. Leave every other record as it is.</p>{record("TXT", `${RECORD}.${d.host}`, proof(d.token))}{record("CNAME", d.host, target())}
              <p className="text-sm text-muted">The first shows that the name is yours, and the second sends visitors here. Some providers want only the part before your main name. New records can take from a few minutes to a day.</p>
              <ActionForm action={checkAddress}>{hidden}<Submit>Check my records</Submit></ActionForm></div>}
            {d.status === "proven" && <p className="text-sm">We’ve seen that the name is yours. Our team is connecting it, and we’ll tell you when it works. Keep both records in place.</p>}
            {d.status === "on" && <p className="text-sm">{d.seen_at ? `Visitors last came through it on ${dateTime(d.seen_at)}.` : "Open it once to check that it works. A new address can need a few minutes."} <a href={`https://${d.host}`} target="_blank" rel="noreferrer noopener" className="font-semibold text-link">Open it</a></p>}
            {d.status === "stopped" && <Notice tone="danger" title="Visitors can’t use this address">{d.note} <Link href={`/app/${slug}/support`} className="font-semibold underline">Write to support</Link> about it.</Notice>}
            <div className="mt-5 space-y-4 border-t pt-4"><ActionForm action={setFirstPage} className="flex flex-wrap items-end gap-3">{hidden}<div className="min-w-0 flex-1 basis-56"><SelectField label="First page" name="home" hint="What people see when they open the address by itself." options={options(d.brand_id)} defaultValue={d.home_page_id ?? ""} id={`home-${d.id}`} /></div><Submit variant="secondary" size="sm">Save first page</Submit></ActionForm>
              {d.status !== "stopped" && <ActionForm action={removeAddress} confirm={`Remove ${d.host}? Links that use it stop working.`}>{hidden}<Submit variant="ghost" size="sm">Remove this address</Submit></ActionForm>}</div>
          </Panel>); }) : <Panel><Empty title="No web address yet">{f?.has_access ? "Add one with the form. We’ll show you what to do next." : "You can add one once your plan includes it."}</Empty></Panel>}</div>
        {f?.has_access && <Panel title="Add a web address" className="max-lg:order-first">{mine.length ? <ActionForm action={addAddress} resetOnOk className="space-y-4"><input type="hidden" name="slug" value={slug} />
          <TextField label="Web address" name="host" required maxLength={260} placeholder="offers.yourshop.com" hint="Put something in front of your main name. Don’t use the address of your existing website." autoCapitalize="none" spellCheck={false} />
          <SelectField label="Brand" name="brand" required options={mine.map((b) => ({ value: b.id, label: b.name }))} hint="The address shows this brand’s live pages." /><Submit>Add this address</Submit></ActionForm> : <p className="text-sm">Make a landing page first. <Link href={`/app/${slug}/modules/landing_pages/new`} className="font-semibold text-link">Make a page</Link></p>}</Panel>}
      </div></>
  );
}
