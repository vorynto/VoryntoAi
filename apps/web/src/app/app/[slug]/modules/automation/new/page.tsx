import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { STARTERS } from "@/lib/automations";
import { automator, choices } from "../data";
import { Editor } from "../editor";
export const metadata = { title: "New automation" };
export default async function New({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }) {
  const w = await automator((await params).slug); const slug = w.tenant.slug, base = `/app/${slug}/modules/automation`; const { from } = await searchParams; const s = STARTERS.find((x) => x.id === from); const mail = w.feature("module.email"), mails = Boolean(mail?.has_access && mail.release_status !== "in_development" && w.can("email.manage")); const crm = Boolean(w.feature("module.crm")?.has_access);
  return (<><Link href={s ? `${base}/new` : base} className="text-sm font-semibold text-link">{s ? "Starting points" : "Automations"}</Link><div className="mt-2"><PageHeader title="New automation" description={s ? "Nothing runs until you turn it on." : "Pick a starting point. You can change every part of it."} /></div>
    {s ? <Editor slug={slug} at={null} draft={{ ...s.draft, brand: null }} isOn={false} crm={crm} choices={await choices(w)} />
      : <ul className="grid gap-4 sm:grid-cols-2">{STARTERS.filter((x) => (crm || x.draft.trigger === "schedule") && (mails || x.id !== "emails")).map((x) => <li key={x.id}><Link href={`${base}/new?from=${x.id}`} className="block h-full rounded-xl border bg-surface p-5 hover:border-muted"><span className="font-semibold">{x.title}</span><span className="mt-1 block text-sm text-muted">{x.about}</span></Link></li>)}</ul>}</>);
}
