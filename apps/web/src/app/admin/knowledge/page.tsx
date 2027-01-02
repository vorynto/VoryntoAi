import Link from "next/link";
import { Badge, ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { date } from "@/lib/format";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "Global Knowledge" };
export default async function Knowledge() {
  const { db } = await requireStaff("knowledge.manage"); const { data, error } = await db.from("platform_guidance").select("id, category, title, is_published, updated_at").order("category").order("sort_order").order("title"); if (error) throw new Error(error.message);
  const groups = [...new Set(data.map((g) => g.category))];
  return (<><PageHeader title="Global Knowledge" description="Advice every AI agent is given, for all businesses or for one kind. It never includes anything from a customer’s workspace." action={<ButtonLink href="/admin/knowledge/new">New note</ButtonLink>} />
    {data.length ? <div className="grid gap-[18px]">{groups.map((c) => <Panel key={c} title={c || "Every business"}><ul className="grid gap-2.5">{data.filter((g) => g.category === c).map((g) => <li key={g.id}><Link href={`/admin/knowledge/${g.id}`} className="item hover:border-brand"><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{g.title}</span><span className="block text-sm text-muted">Changed {date(g.updated_at)}</span></span><Badge tone={g.is_published ? "good" : "neutral"}>{g.is_published ? "In use" : "Draft"}</Badge></Link></li>)}</ul></Panel>)}</div> : <Panel><Empty title="No notes yet">Write one for a rule every business in an industry should follow.</Empty></Panel>}
    <p className="mt-4 text-sm text-muted">An agent gets up to six notes, the ones for its kind of business first. Assistants that reply to customers use only the company’s own facts.</p></>);
}
