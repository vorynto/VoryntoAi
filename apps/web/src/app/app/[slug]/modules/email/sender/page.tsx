import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { ButtonLink, Empty, Field, Notice, PageHeader, Panel, TextField } from "@/components/ui";
import { saveSender } from "../actions";
import { canSend, getBrands, marketer } from "../data";
export const metadata = { title: "Sender details" };
export default async function Sender({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { w, base } = await marketer(slug); const [brands, { data, error }, ready] = await Promise.all([getBrands(w), w.db.from("email_senders").select("brand_id, from_name, reply_to, address").eq("tenant_id", w.tenant.id), canSend(w)]); if (error) throw new Error(error.message);
  return (
    <><p className="mb-3 text-sm"><Link href={base} className="text-link underline">Email Marketing</Link></p><PageHeader title="Sender details" description="Who your emails come from. People trust mail more when they know who sent it." />
      <div className="grid max-w-2xl gap-5">{!ready && <Notice tone="warn">Our team has to connect an email service before anything can be sent. You can fill this in now.</Notice>}
        {brands.length ? brands.map((b) => { const s = data.find((x) => x.brand_id === b.id); return <Panel key={b.id} title={b.name}><ActionForm action={saveSender} className="space-y-4"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="brand" value={b.id} />
          <TextField label="Name people see" name="from_name" id={`${b.id}-from`} required maxLength={80} defaultValue={s?.from_name ?? b.name} /><TextField label="Replies go to" name="reply_to" id={`${b.id}-reply`} type="email" required maxLength={254} defaultValue={s?.reply_to} />
          <Field label="Postal address" htmlFor={`${b.id}-address`} hint="Printed under every email. Many countries require it."><textarea id={`${b.id}-address`} name="address" rows={2} required minLength={10} maxLength={300} defaultValue={s?.address} aria-describedby={`${b.id}-address-hint`} className="field" /></Field><Submit>Save</Submit></ActionForm></Panel>; }) : <Panel><Empty title="Add a brand first"><ButtonLink size="sm" href={`/app/${slug}/brands`}>Open brands</ButtonLink></Empty></Panel>}</div></>
  );
}
