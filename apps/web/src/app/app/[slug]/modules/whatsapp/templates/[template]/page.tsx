import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Notice, PageHeader, Panel } from "@/components/ui";
import { UUID } from "@/lib/studio";
import { CATEGORIES, fillTemplate, LANGUAGES, TEMPLATE_STATUS, templateReason, type Category } from "@/lib/whatsapp";
import { copyTemplate, removeTemplate, submitTemplate } from "../../actions";
import { getNumbers, templatesWorkspace } from "../data";
import { TemplateForm } from "../form";
export const metadata = { title: "Template" };
export default async function Template({ params }: { params: Promise<{ slug: string; template: string }> }) {
  const { slug, template } = await params, w = await templatesWorkspace(slug); if (!UUID.test(template)) notFound();
  const [numbers, { data: t, error }] = await Promise.all([getNumbers(w), w.db.from("whatsapp_templates").select("*").eq("id", template).eq("tenant_id", w.tenant.id).neq("status", "retired").maybeSingle()]); if (error) throw new Error(error.message); if (!t) notFound();
  const n = numbers.find((x) => x.id === t.number_id)!, practice = n.kind === "practice", setup = w.can("integrations.manage"), draft = t.status === "draft", [label, tone] = TEMPLATE_STATUS[t.status]!, why = templateReason(t.reason), hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="template" value={t.id} /></>;
  return <>{["submitting", "pending"].includes(t.status) && <AutoRefresh />}<Link href={`/app/${slug}/modules/whatsapp/templates`} className="text-sm font-semibold text-link">Templates</Link>
    <div className="mt-2"><PageHeader title={t.title} description={[CATEGORIES[t.category as Category][0], LANGUAGES[t.language], n.label].join(", ")} action={<Badge tone={tone}>{label}</Badge>} /></div>
    <div className="space-y-5">
      {why && <Notice tone="warn" title={draft ? "It couldn’t be sent for approval" : label}>{why}</Notice>}{practice && t.status === "approved" && <Notice title="Approved for practice">WhatsApp hasn’t seen this one. With a real number, it decides.</Notice>}
      {draft && setup ? <Panel title="Words"><TemplateForm key={t.updated_at} slug={slug} numbers={[]} number={t.number_id} start={t} /></Panel> : <Panel title="Words"><div className="max-w-md rounded-xl bg-tint px-4 py-3 text-sm break-words whitespace-pre-line">{fillTemplate(t.body, t.samples)}{t.footer && <span className="mt-2 block text-muted">{t.footer}</span>}</div>{t.samples.length > 0 && <p className="mt-3 text-sm text-muted">Shown with your examples: {t.samples.join(", ")}.</p>}{t.status === "approved" && <p className="mt-3 text-sm text-muted">Send it from a chat or a lead.</p>}</Panel>}
      {setup && <div className="flex flex-wrap items-start gap-3">{draft && <ActionForm action={submitTemplate} confirm="Send the saved draft for approval? Its words can’t be changed after that.">{hidden}<Submit>Send for approval</Submit></ActionForm>}<ActionForm action={copyTemplate}>{hidden}<Submit variant="secondary">Make a copy</Submit></ActionForm>{t.status !== "submitting" && <ActionForm action={removeTemplate} confirm={draft || practice ? "Remove this template?" : "Remove this template here? It stays in WhatsApp Manager."}>{hidden}<Submit variant="danger">Remove</Submit></ActionForm>}</div>}
    </div></>;
}
