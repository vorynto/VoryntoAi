import Link from "next/link";
import { Badge, Button, Empty, PageHeader, Panel, SelectField } from "@/components/ui";
import { date } from "@/lib/format";
import { KINDS, playbookFor, type Kind } from "@/lib/playbook";
import { getWorkspace } from "@/lib/session";
export const metadata = { title: "Industry Playbook" };
export default async function Playbook({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ for?: string }> }) {
  const { slug } = await params, w = await getWorkspace(slug), base = `/app/${slug}`, usable = (k: string) => { const f = w.feature(k); return Boolean(f?.has_access && f.release_status !== "in_development"); };
  const [{ data: t }, { data, error }] = await Promise.all([w.db.from("tenants").select("business_category").eq("id", w.tenant.id).single(), w.db.from("playbook_items").select("id, category, kind, title, body, source, source_date").eq("is_published", true).order("sort_order").order("title")]); if (error) throw new Error(error.message);
  const have = [...new Set(data.map((i) => i.category))].filter(Boolean).sort(), own = t?.business_category ?? null, chosen = playbookFor((await searchParams).for, own, have), items = data.filter((i) => i.category === chosen || i.category === "");
  const facts = ["command_center", "whatsapp", "voice"].some((k) => usable(`module.${k}`)), asked = items.filter((i) => i.kind === "question").map((i) => i.title);
  const { data: known } = facts && asked.length ? await w.db.from("knowledge_facts").select("title").eq("tenant_id", w.tenant.id).in("title", asked) : { data: null }; const answered = new Set(known?.map((k) => k.title));
  const may = { task: w.can("tasks.edit"), post: usable("module.social") && w.can("social.edit"), poster: usable("module.poster_design") && w.can("creative.edit"), answer: facts && w.can("brands.edit") };
  const links = (kind: string, id: string, title: string): [string, string][] => [
    ...(kind === "content" && may.post ? [["Write a post", `modules/social/new?idea=${id}`]] : []), ...(["content", "creative", "campaign"].includes(kind) && may.poster ? [["Make a poster", `modules/poster_design/new?idea=${id}`]] : []),
    ...(kind === "question" && may.answer ? [answered.has(title) ? ["See your answer", `modules/command_center/facts?q=${encodeURIComponent(title)}`] : ["Write your answer", `modules/command_center/facts?answer=${id}#add`]] : []),
    ...(["strategy", "campaign", "content", "measure"].includes(kind) && may.task ? [["Make it a task", `tasks/new?idea=${id}`]] : [])] as [string, string][];
  return (<><PageHeader title={chosen ? `Playbook: ${chosen}` : "Industry Playbook"} description="Ideas and reminders to start from, written for your kind of business. They’re general advice, so use what fits." />
    {have.length > 0 && <form className="mb-5 flex max-w-md items-end gap-2"><div className="min-w-0 flex-1"><SelectField label="Kind of business" name="for" defaultValue={chosen} placeholder="Choose one" options={have} /></div><Button type="submit" variant="secondary">Show</Button></form>}
    {!chosen && have.length > 0 && <p className="mb-5 text-sm text-muted">{own ? `There’s no playbook for “${own}” yet. These ideas suit every business.` : "Your company has no kind of business chosen, so these ideas suit everyone."}{!own && w.can("settings.manage") && <> <Link href={`${base}/settings`} className="text-link underline">Choose it in Settings</Link></>}</p>}
    {items.length ? <div className="gap-[18px] lg:columns-2">{(Object.keys(KINDS) as Kind[]).map((k) => { const list = items.filter((i) => i.kind === k).sort((a, b) => Number(a.category === "") - Number(b.category === "")); return list.length > 0 && <div key={k} className="mb-[18px] break-inside-avoid"><Panel title={KINDS[k][0]} description={KINDS[k][1]}><ul className="divide-y">{list.map((i) => { const go = links(k, i.id, i.title); return (
      <li key={i.id} className="py-3 first:pt-0 last:pb-0"><p className="flex flex-wrap items-center gap-2 font-semibold break-words">{i.title}{answered.has(i.title) && k === "question" && <Badge tone="good">Answered</Badge>}</p>{k !== "question" && <p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted">{i.body}</p>}{i.source && <p className="mt-1 text-xs break-words text-muted">Source: {i.source}{i.source_date && `, ${date(i.source_date)}`}</p>}
        {go.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm">{go.map(([label, to]) => <Link key={to} aria-label={`${label}: ${i.title}`} href={`${base}/${to}`} className="inline-block py-1 font-semibold text-link">{label}</Link>)}</p>}</li>); })}</ul></Panel></div>; })}</div> : <Panel><Empty title="Nothing here yet">Advice for your kind of business will appear here.</Empty></Panel>}</>);
}
