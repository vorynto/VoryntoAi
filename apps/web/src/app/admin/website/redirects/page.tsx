import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { PageHeader, Panel, TextField } from "@/components/ui";
import { requireStaff } from "@/lib/session";
import { deleteRedirect, saveRedirect } from "../actions";
export const metadata = { title: "Moved addresses" };
export default async function Redirects() {
  const s = await requireStaff("website.edit"), { data, error } = await s.db.from("site_redirects").select("from_path, to_path").order("from_path"); if (error) throw new Error(error.message); const publish = s.can("website.publish");
  return (<><Link href="/admin/website" className="text-sm font-semibold text-link">Website and blog</Link><div className="mt-2"><PageHeader title="Moved addresses" description="Used only when nothing else is at the old address. It works straight away." /></div><div className="grid gap-5">
    {publish && <Panel title="Add one"><ActionForm action={saveRedirect} resetOnOk className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><TextField label="Old address" name="from" placeholder="/old-page" required maxLength={300} hint="The part after the website’s name, starting with /." /><TextField label="Send people to" name="to" placeholder="/pricing" required maxLength={500} hint="A page of ours, or a full address starting with https://." /></div><Submit>Add</Submit></ActionForm></Panel>}
    <Panel title="Addresses">{data.length ? <ul className="-my-2 divide-y">{data.map((r) => <li key={r.from_path} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 break-all">{r.from_path} <span className="text-muted">goes to</span> {r.to_path}</span>{publish && <ActionForm action={deleteRedirect}><input type="hidden" name="from" value={r.from_path} /><Submit size="sm" variant="secondary" aria-label={`Remove ${r.from_path}`}>Remove</Submit></ActionForm>}</li>)}</ul> : <p className="text-sm text-muted">None yet.</p>}</Panel></div></>);
}
