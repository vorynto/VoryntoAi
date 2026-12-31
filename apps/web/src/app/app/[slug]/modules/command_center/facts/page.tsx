import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Button, Empty, Field, PageHeader, Panel, SelectField, TextField } from "@/components/ui";
import { FACT_KINDS, isStale, type FactKind } from "@/lib/command";
import { date } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { activeBrands } from "../../../tasks/data";
import { confirmFact, deleteFact, saveFact } from "../actions";
export const metadata = { title: "Facts" };
const PAGE = 30;
type Fact = { id: string; kind: string; title: string; body: string; source: string; brand_id: string | null };
function FactForm({ slug, brands, fact }: { slug: string; brands: { id: string; name: string }[]; fact?: Fact }) {
  const at = (n: string) => `${n}-${fact?.id ?? "new"}`;
  return (
    <ActionForm action={saveFact} className="space-y-4" resetOnOk={!fact}><input type="hidden" name="slug" value={slug} />{fact && <input type="hidden" name="fact" value={fact.id} />}
      <TextField label="Title" name="title" id={at("title")} required maxLength={160} defaultValue={fact?.title} placeholder="Delivery charges" />
      <Field label="Details" htmlFor={at("body")}><textarea id={at("body")} name="body" rows={4} required maxLength={2000} defaultValue={fact?.body} className="field" /></Field>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1"><SelectField label="Kind" name="kind" id={at("kind")} defaultValue={fact?.kind ?? "product"} options={Object.entries(FACT_KINDS).map(([value, label]) => ({ value, label }))} /><SelectField label="Brand" name="brand" id={at("brand")} defaultValue={fact?.brand_id ?? ""} placeholder="The whole company" options={brands.map((b) => ({ value: b.id, label: b.name }))} /></div>
      <TextField label="Where it comes from (optional)" name="source" id={at("source")} maxLength={200} defaultValue={fact?.source} placeholder="Price list, January" /><Submit size={fact ? "sm" : "md"}>{fact ? "Save fact" : "Add fact"}</Submit>
    </ActionForm>
  );
}
export default async function Facts({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; page?: string }> }) {
  const { slug } = await params; const w = await getWorkspace(slug); const usable = (k: string) => { const f = w.feature(k); return Boolean(f?.has_access && f.release_status !== "in_development"); }, command = usable("module.command_center"), whatsapp = usable("module.whatsapp"); if (!command && !whatsapp && !usable("module.voice")) notFound();
  const s = await searchParams; const q = (s.q ?? "").trim().slice(0, 100), page = Math.min(100, Math.max(1, Number(s.page) || 1)); const base = `/app/${slug}/modules/command_center`, edit = w.can("brands.edit");
  let find = w.db.from("knowledge_facts").select("id, kind, title, body, source, brand_id, checked_at, brands(name)", { count: "exact" }).eq("tenant_id", w.tenant.id); if (q) find = find.textSearch("words", q, { type: "websearch", config: "english" });
  const [{ data, count, error }, brands] = await Promise.all([find.order("title").range((page - 1) * PAGE, page * PAGE - 1), activeBrands(w)]); if (error && error.code !== "PGRST103") throw new Error(error.message);
  const link = (n: number) => `${base}/facts?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;
  return (
    <><p className="mb-3 text-sm"><Link href={command ? base : `/app/${slug}/modules/${whatsapp ? "whatsapp" : "voice"}`} className="text-link underline">{command ? "AI Command Center" : whatsapp ? "AI WhatsApp Chatbot" : "AI Voice Calling"}</Link></p>
      <PageHeader title="Facts about your business" description="Products, prices, policies and answers to common questions. The AI Command Center and the WhatsApp assistant use the ones that match." />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <form className="flex gap-2" role="search"><label htmlFor="facts-q" className="sr-only">Find a fact</label><input id="facts-q" type="search" name="q" defaultValue={q} maxLength={100} placeholder="Find a fact" className="field" /><Button type="submit" variant="secondary">Find</Button></form>
          {data?.length ? <ul className="space-y-3">{data.map((x) => { const old = isStale(x.checked_at); return (
            <li key={x.id} className="rounded-xl border bg-surface p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-base break-words">{x.title}</h2><p className="text-sm text-muted">{FACT_KINDS[x.kind as FactKind]}, {x.brands?.name ?? "the whole company"}</p></div>{old && <Badge tone="warn">Check this is still right</Badge>}</div>
              <p className="mt-2 text-sm break-words whitespace-pre-line">{x.body}</p><p className="mt-2 text-xs text-muted">{x.source && `From: ${x.source}. `}Last checked {date(x.checked_at)}.</p>
              {edit && <div className="mt-2 flex flex-wrap items-start gap-x-2"><details className="min-w-0 grow"><summary className="py-1.5 text-sm font-semibold text-link">Edit<span className="sr-only"> {x.title}</span></summary><div className="mt-3 rounded-lg bg-sunken p-4"><FactForm slug={slug} brands={brands} fact={x} /></div></details>
                {old && <ActionForm action={confirmFact}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="fact" value={x.id} /><Submit size="sm" variant="ghost">Still right<span className="sr-only">: {x.title}</span></Submit></ActionForm>}
                <ActionForm action={deleteFact} confirm={`Delete “${x.title}”?`}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="fact" value={x.id} /><Submit size="sm" variant="ghost">Delete<span className="sr-only"> {x.title}</span></Submit></ActionForm></div>}</li>); })}</ul>
            : <Empty title={q ? "Nothing matches" : "No facts yet"}>{q ? <Link href={`${base}/facts`} className="text-link underline">Show all</Link> : edit ? "Start with what customers ask most often." : "Someone who can edit brands can add them."}</Empty>}
          {(count ?? 0) > PAGE && <nav aria-label="Pages" className="flex justify-between text-sm">{page > 1 ? <Link href={link(page - 1)} className="text-link underline">Previous</Link> : <span />}{page * PAGE < (count ?? 0) && <Link href={link(page + 1)} className="text-link underline">Next</Link>}</nav>}
        </div>
        {edit && <Panel title="Add a fact" description="Don’t save passwords, bank details or customers’ personal details."><FactForm slug={slug} brands={brands} /></Panel>}
      </div></>
  );
}
