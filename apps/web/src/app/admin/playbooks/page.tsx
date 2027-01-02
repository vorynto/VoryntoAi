import Link from "next/link";
import { Badge, Button, ButtonLink, Empty, PageHeader, Panel, SelectField } from "@/components/ui";
import { CATEGORIES } from "@/lib/content/places";
import { KINDS, type Kind } from "@/lib/playbook";
import { requireStaff } from "@/lib/session";
export const metadata = { title: "Industry Playbooks" };
export default async function Playbooks({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const { db } = await requireStaff("knowledge.manage"), asked = (await searchParams).for, chosen = CATEGORIES.find((c) => c === asked) ?? "";
  const { data, error } = await db.from("playbook_items").select("id, kind, title, is_published").eq("category", chosen).order("sort_order").order("title"); if (error) throw new Error(error.message);
  return (<><PageHeader title="Industry Playbooks" description="Advice every company can read, by kind of business. The “Be careful with” notes are also given to the AI agents." action={<ButtonLink href={`/admin/playbooks/new${chosen && `?for=${encodeURIComponent(chosen)}`}`}>New entry</ButtonLink>} />
    <form className="mb-5 flex max-w-md items-end gap-2"><div className="min-w-0 flex-1"><SelectField label="Kind of business" name="for" defaultValue={chosen} placeholder="Every business" options={CATEGORIES} /></div><Button type="submit" variant="secondary">Show</Button></form>
    {data.length ? <div className="grid items-start gap-[18px] lg:grid-cols-2">{(Object.keys(KINDS) as Kind[]).filter((k) => data.some((i) => i.kind === k)).map((k) => <Panel key={k} title={KINDS[k][0]}><ul className="grid gap-2.5">{data.filter((i) => i.kind === k).map((i) => <li key={i.id}><Link href={`/admin/playbooks/${i.id}`} className="item hover:border-brand"><span className="min-w-0 flex-1 font-semibold break-words">{i.title}</span><Badge tone={i.is_published ? "good" : "neutral"}>{i.is_published ? "Shown" : "Draft"}</Badge></Link></li>)}</ul></Panel>)}</div> : <Panel><Empty title="Nothing here yet">Companies of this kind see only the advice for every business.</Empty></Panel>}</>);
}
