import Link from "next/link";
import { ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { date } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { PreviewButton, State } from "./parts";
export const metadata = { title: "Website and blog" };
export default async function Website() {
  const { db } = await requireStaff("website.edit"); const { data, error } = await db.from("site_docs").select("id, kind, slug, title, version, live_version, archived, updated_at").neq("kind", "words").order("updated_at", { ascending: false }).limit(500);
  if (error?.code === "PGRST205" || error?.code === "42P01") return <><PageHeader title="Website and blog" /><Empty title="The database needs its update first">Run the website update in Supabase, then refresh this page.</Empty></>; if (error) throw new Error(error.message);
  const list = (kind: string, none: string) => { const rows = data.filter((d) => d.kind === kind); return rows.length ? <ul className="-my-3 divide-y">{rows.map((d) => <li key={d.id}><Link href={`/admin/website/${d.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-link"><span className="min-w-0 font-medium break-words">{d.title}</span><span className="flex flex-wrap items-center gap-2 text-sm text-muted">Changed {date(d.updated_at)}<State d={d} /></span></Link></li>)}</ul> : <p className="text-sm text-muted">{none}</p>; };
  return (<><PageHeader title="Website and blog" description="Visitors see a change only after you publish it." action={<PreviewButton path="/">Preview the website</PreviewButton>} /><div className="grid gap-5">
    <Panel title="Blog posts" action={<ButtonLink href="/admin/website/new-post" size="sm">New post</ButtonLink>}>{list("post", "No posts yet. “Blog” appears in the website’s menu once you publish the first one.")}</Panel>
    <Panel title="Extra pages" description="For case studies, partners or anything else that needs its own page." action={<ButtonLink href="/admin/website/new-page" size="sm">New page</ButtonLink>}>{list("page", "No extra pages yet.")}</Panel>
    <Panel title="Words on the built-in pages" description="Home, About, Contact, services, industries, questions, footer and legal pages." action={<ButtonLink href="/admin/website/words" size="sm" variant="secondary">Change the words</ButtonLink>}><p className="text-sm text-muted">Prices and plan limits come from Plans and pricing. The name, email address and announcement bar are in Settings.</p></Panel>
    <Panel title="Moved addresses" description="Send people from an old address to the right page." action={<ButtonLink href="/admin/website/redirects" size="sm" variant="secondary">Manage addresses</ButtonLink>}><p className="text-sm text-muted">When you change the address of a published post or page, this is done for you.</p></Panel></div></>);
}
