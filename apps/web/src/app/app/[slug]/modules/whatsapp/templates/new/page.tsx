import Link from "next/link";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { getNumbers, templatesWorkspace } from "../data";
import { TemplateForm } from "../form";
export const metadata = { title: "New template" };
export default async function NewTemplate({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, w = await templatesWorkspace(slug, true), base = `/app/${slug}/modules/whatsapp`, numbers = await getNumbers(w);
  return <><Link href={`${base}/templates`} className="text-sm font-semibold text-link">Templates</Link><div className="mt-2"><PageHeader title="New template" /></div>
    {numbers.length ? <Panel><TemplateForm slug={slug} numbers={numbers.sort((a, b) => Number(a.kind === "practice") - Number(b.kind === "practice")).map((n) => ({ value: n.id, label: n.label }))} /></Panel> : <Empty title="Start with a practice chat"><Link href={base} className="text-link underline">Open WhatsApp chats</Link></Empty>}</>;
}
