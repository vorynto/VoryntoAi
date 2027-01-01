import Link from "next/link";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui";
import { DOCUMENT_STATUS, MAX_DOCUMENT } from "@/lib/documents";
import { date } from "@/lib/format";
import { size } from "@/lib/media";
import { activeBrands } from "../../../../tasks/data";
import { factsFor } from "../data";
import { AddDocument } from "./add";
export const metadata = { title: "Documents" };
export default async function Documents({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { w, base, edit } = await factsFor(slug); const back = <p className="mb-3 text-sm"><Link href={base} className="text-link underline">Facts about your business</Link></p>;
  if (!edit) return <>{back}<Empty title="Your role doesn’t include this">Someone who can edit brands can add facts from documents.</Empty></>;
  const [docs, files, brands] = await Promise.all([w.db.from("knowledge_documents").select("asset_id, status, created_at, brand_assets(name, bytes), brands(name)").eq("tenant_id", w.tenant.id).order("created_at", { ascending: false }).limit(100),
    w.db.from("brand_assets").select("id, name, bytes").eq("tenant_id", w.tenant.id).eq("kind", "document").eq("status", "ready").lte("bytes", MAX_DOCUMENT).order("created_at", { ascending: false }).limit(100), activeBrands(w)]);
  if (docs.error?.code === "PGRST205") return <>{back}<Empty title="Opening soon">Adding facts from a document is being set up. You can still type facts yourself.</Empty></>; // until the database update is in
  const bad = docs.error ?? files.error; if (bad) throw new Error(bad.message); const used = new Set(docs.data!.map((d) => d.asset_id)), rest = files.data!.filter((f) => !used.has(f.id));
  return (
    <>{back}<PageHeader title="Facts from documents" description="Add a price list, brochure or policy. We split its words into parts, and you choose which ones the assistants may use." />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Panel title="Documents">{docs.data!.length ? <ul className="-my-3 divide-y">{docs.data!.map((d) => <li key={d.asset_id}><Link href={`${base}/documents/${d.asset_id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{d.brand_assets?.name}</span><span className="block text-sm text-muted">{d.brands?.name}, added {date(d.created_at)}</span></span><Badge tone={d.status === "failed" ? "danger" : "neutral"}>{d.status === "ready" ? "Read" : DOCUMENT_STATUS[d.status as keyof typeof DOCUMENT_STATUS]}</Badge></Link></li>)}</ul> : <Empty title="No documents yet">Nothing in a document is used for answers until you keep it.</Empty>}</Panel>
          {rest.length > 0 && <Panel title="From your media library"><ul className="-my-3 divide-y">{rest.map((f) => <li key={f.id}><Link href={`${base}/documents/${f.id}`} className="flex flex-wrap justify-between gap-x-4 py-3 text-sm hover:text-link"><span className="min-w-0 font-medium break-words">{f.name}</span><span className="text-muted">{size(f.bytes)}</span></Link></li>)}</ul></Panel>}
        </div>
        <Panel title="Add a document" description="Don’t add files with customers’ personal details, passwords or bank details.">{brands.length ? <AddDocument slug={slug} brands={brands} /> : <Empty title="Add a brand first"><Link href={`/app/${slug}/brands`} className="text-link underline">Open brands</Link></Empty>}</Panel>
      </div></>
  );
}
