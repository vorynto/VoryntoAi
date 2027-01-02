import Link from "next/link";
import { Badge, ButtonLink, Empty, PageHeader, Panel } from "@/components/ui";
import { CATEGORIES, LANGUAGES, TEMPLATE_STATUS, type Category } from "@/lib/whatsapp";
import { getNumbers, templatesWorkspace } from "./data";
export const metadata = { title: "WhatsApp templates" };
export default async function Templates({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await templatesWorkspace(slug), base = `/app/${slug}/modules/whatsapp`, setup = w.can("integrations.manage");
  const [numbers, { data, error }] = await Promise.all([getNumbers(w), w.db.from("whatsapp_templates").select("id, title, category, language, status, body, number_id").eq("tenant_id", w.tenant.id).neq("status", "retired").order("updated_at", { ascending: false }).limit(300)]); if (error) throw new Error(error.message);
  const make = setup && numbers.length > 0 && <ButtonLink href={`${base}/templates/new`}>New template</ButtonLink>;
  return <><Link href={base} className="text-sm font-semibold text-link">All chats</Link><div className="mt-2"><PageHeader title="Templates" description="Messages WhatsApp approves in advance. You need one to write first, or to write again after 24 hours." action={data.length > 0 && make} /></div>
    {data.length ? <Panel><ul className="-my-2 divide-y">{data.map((t) => { const [label, tone] = TEMPLATE_STATUS[t.status]!; return <li key={t.id}><Link href={`${base}/templates/${t.id}`} className="flex flex-wrap items-start justify-between gap-3 py-3.5 hover:text-link"><span className="min-w-0 flex-1 basis-52"><span className="font-medium break-words">{t.title}</span><span className="block truncate text-sm text-muted">{t.body}</span><span className="block text-xs text-muted">{[CATEGORIES[t.category as Category][0], LANGUAGES[t.language], numbers.find((n) => n.id === t.number_id)?.label].filter(Boolean).join(", ")}</span></span><Badge tone={tone}>{label}</Badge></Link></li>; })}</ul></Panel>
      : <Empty title={numbers.length ? "No templates yet" : "Start with a practice chat"}>{numbers.length ? (setup ? <><span className="mb-4 block">A booking reminder or an order update is a good first one.</span>{make}</> : "An administrator can add one.") : <Link href={base} className="text-link underline">Open WhatsApp chats</Link>}</Empty>}</>;
}
