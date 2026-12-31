import Link from "next/link";
import { Badge, ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { date } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { SECTIONS } from "@/lib/support";
export const metadata = { title: "Help articles" };
export default async function Articles() {
  const { db } = await requireStaff("help.manage"); const { data, error } = await db.from("help_articles").select("id, title, section, is_published, updated_at").order("sort_order").order("title"); if (error) throw new Error(error.message);
  const gaps = await db.rpc("admin_help_gaps"); if (gaps.error) console.error(gaps.error.message);
  const WHY: Record<string, string> = { none: "Nothing found", articles: "Not answered", unhelpful: "Didn’t help" };
  return (<><PageHeader title="Help articles" description="Published articles appear in the help centre on the website." action={<ButtonLink href="/admin/help/new">New article</ButtonLink>} />
    {data.length ? <div className="grid gap-5">{Object.entries(SECTIONS).map(([k, name]) => { const rows = data.filter((a) => a.section === k); return rows.length > 0 && <Panel key={k} title={name}><ul className="-my-3 divide-y">{rows.map((a) => <li key={a.id}><Link href={`/admin/help/${a.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-link"><span className="font-medium">{a.title}</span><span className="flex items-center gap-3 text-sm text-muted">Changed {date(a.updated_at)}<Badge tone={a.is_published ? "good" : "neutral"}>{a.is_published ? "Published" : "Draft"}</Badge></span></Link></li>)}</ul></Panel>; })}</div> : <Empty title="No articles yet">Write one for a question customers keep asking.</Empty>}
    {!!gaps.data?.length && <div className="mt-5"><Panel title="Questions the articles didn’t answer" description="Asked in the last 30 days. We don’t show who asked. Write or improve an article for the ones that keep coming back."><ul className="-my-2 divide-y">{gaps.data.map((g, i) => <li key={i} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5 text-sm"><span className="min-w-0 break-words">{g.question}</span><span className="text-muted">{WHY[g.status]}, {date(g.asked_at)}</span></li>)}</ul></Panel></div>}</>);
}
