import Link from "next/link";
import { notFound } from "next/navigation";
import { postBriefSchema } from "@vorynto/poster/post";
import { Notice, PageHeader } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { PostFormFor } from "../../form-data";
export const metadata = { title: "Rewrite post" };
export default async function Rewrite({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id) || !w.can("social.edit")) notFound();
  const { data: p } = await w.db.from("social_posts").select("*").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!p || ["generating", "archived", "posted", "skipped"].includes(p.status)) notFound();
  const { data: v } = p.current_version_id ? await w.db.from("social_post_versions").select("design_id, asset_id").eq("id", p.current_version_id).maybeSingle() : { data: null }; const brief = postBriefSchema.safeParse(p.brief);
  return (
    <>
      <Link href={`/app/${slug}/modules/social/${id}`} className="text-sm font-semibold text-link">Back to the post</Link><div className="mt-2"><PageHeader title="Write it again" /></div>
      {["in_review", "approved"].includes(p.status) && <div className="mb-6"><Notice tone="warn">{p.status === "approved" ? "This post is approved. New captions need their own approval." : "This post is waiting for approval. New captions withdraw that request."}</Notice></div>}
      <PostFormFor w={w} initial={{ post: p.id, brand: p.brand_id, title: p.title, channels: p.channels, brief: brief.success ? brief.data : undefined, picture: { design: v?.design_id ?? null, asset: v?.asset_id ?? null } }} />
    </>
  );
}
