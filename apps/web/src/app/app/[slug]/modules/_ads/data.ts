import "server-only";
import { notFound } from "next/navigation";
import { adContentSchema, type AdPlatform } from "@vorynto/poster/ads";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
export async function getPlan(slug: string, platform: AdPlatform, id: string) {
  const w = await getWorkspace(slug); if (!UUID.test(id) || !w.feature(`module.${platform}`)?.has_access || !w.can(`${platform}.view`)) notFound();
  const { data: p, error } = await w.db.from("ad_plans").select("*, brands(name), designs(name, approved_version_id)").eq("id", id).eq("tenant_id", w.tenant.id).eq("platform", platform).maybeSingle(); if (error) throw new Error(error.message); if (!p) notFound();
  return { w, p, content: adContentSchema.parse(p.content), base: `/app/${slug}/modules/${platform}` };
}
export const OPEN = ["draft", "in_review", "changes_requested", "approved"];
