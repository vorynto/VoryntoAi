import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { buttonClass, Notice, PageHeader, Panel } from "@/components/ui";
import { failureText, MAX_DOCUMENT, noteText, worthRetrying } from "@/lib/documents";
import { size } from "@/lib/media";
import { UUID } from "@/lib/studio";
import { factsFor } from "../../data";
import { forget, read } from "../actions";
import { Parts } from "./parts";
export const metadata = { title: "Document" };
export default async function DocumentPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const { w, base, edit } = await factsFor(slug); if (!UUID.test(id) || !edit) notFound();
  const [file, doc, parts, facts] = await Promise.all([w.db.from("brand_assets").select("name, bytes, brands(name)").eq("id", id).eq("tenant_id", w.tenant.id).eq("kind", "document").eq("status", "ready").maybeSingle(), w.db.from("knowledge_documents").select("status, failure, notes").eq("asset_id", id).maybeSingle(),
    w.db.from("document_parts").select("n, kind, title, body, kept").eq("asset_id", id).order("n").limit(200), w.db.from("knowledge_facts").select("id", { count: "exact", head: true }).eq("document_id", id)]);
  if (!file.data || doc.error?.code === "PGRST205") notFound(); const bad = file.error ?? doc.error ?? parts.error ?? facts.error; if (bad) throw new Error(bad.message);
  const f = file.data, d = doc.data, list = parts.data!; const fields = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="asset" value={id} /></>; const note = d && noteText(d.notes);
  return (
    <><p className="mb-3 text-sm"><Link href={`${base}/documents`} className="text-link underline">Facts from documents</Link></p>
      <PageHeader title={f.name} description={`${f.brands?.name}, ${size(f.bytes)}`} action={<a href={`/api/assets/${id}?download=1`} className={buttonClass({ variant: "secondary" })}>Download</a>} />
      {!d ? <Panel title="Not read yet"><p className="mb-4 text-sm">{f.bytes > MAX_DOCUMENT ? "This file is over 20 MB, which is too large to read. Split it into smaller files." : "We’ll split its words into parts for you to check. It uses no AI credits."}</p>{f.bytes <= MAX_DOCUMENT && <ActionForm action={read}>{fields}<Submit>Read this document</Submit></ActionForm>}</Panel>
        : d.status === "reading" ? <div role="status"><AutoRefresh every={3000} /><Panel title="Reading the document"><p className="text-sm text-muted">This usually takes less than a minute. You can leave this page.</p></Panel></div>
        : d.status === "failed" ? <div className="space-y-4"><Notice tone="danger" title="We couldn’t read this document">{failureText(d.failure)}</Notice>{worthRetrying(d.failure) && <ActionForm action={read}>{fields}<Submit>Try again</Submit></ActionForm>}</div>
        : <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-4">{note && <Notice>{note}</Notice>}<Parts key={list.filter((p) => p.kept).length} slug={slug} asset={id} parts={list} /></div>
          <div className="space-y-5"><Panel title="Check before you keep"><ul className="list-disc space-y-1.5 pl-5 text-sm"><li>Are the prices and dates still right?</li><li>Does each part make sense on its own?</li><li>Is anything here only for your team?</li></ul><p className="mt-3 text-sm text-muted">Only the parts you keep are used for answers. You can change them afterwards in Facts.</p></Panel>
            {list.some((p) => p.kept) && <Panel title="Facts from this document"><p className="mb-4 text-sm">{facts.count ?? 0} in use. If this document is out of date, remove them together and add the new one.</p><ActionForm action={forget} confirm="Remove every fact that came from this document? The file stays in your media library.">{fields}<Submit size="sm" variant="danger">Remove its facts</Submit></ActionForm></Panel>}</div>
        </div>}
    </>
  );
}
