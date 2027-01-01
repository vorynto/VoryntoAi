import Link from "next/link";
import { notFound } from "next/navigation";
import { briefSchema } from "@vorynto/poster/model";
import { Notice, PageHeader } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { Brief } from "../../brief";
export const metadata = { title: "Edit brief" };
export default async function EditBrief({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id) || !w.can("creative.edit")) notFound();
  const { data: d } = await w.db.from("designs").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!d || d.size_of || ["generating", "archived"].includes(d.status)) notFound();
  return (
    <>
      <Link href={`/app/${slug}/modules/poster_design/${id}`} className="text-sm font-semibold text-link">Back to the poster</Link>
      <div className="mt-2"><PageHeader title="New designs from this brief" /></div>
      {d.status === "in_review" && <div className="mb-6"><Notice tone="warn">This poster is waiting for approval. Making new designs withdraws that request.</Notice></div>}
      <Brief w={w} initial={{ design: d.id, brand: d.brand_id, name: d.name, format: d.format, brief: briefSchema.parse(d.brief) }} />
    </>
  );
}
