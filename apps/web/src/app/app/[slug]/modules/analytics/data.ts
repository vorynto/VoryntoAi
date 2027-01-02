import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/session";
/** The workspace, if this person may type in advertising spend here. */
export async function spender(slug: string) {
  const w = await getWorkspace(slug); const f = w.feature("module.analytics"); if (!f?.has_access || f.release_status === "in_development" || !w.can("analytics.spend")) notFound(); return w;
}
/** The workspace, if this person may send reports to others. */
export async function reporter(slug: string) {
  const w = await getWorkspace(slug); const f = w.feature("module.analytics"); if (!f?.has_access || f.release_status === "in_development" || !w.can("analytics.view") || !w.can("analytics.export")) notFound(); return w;
}
export async function brandsOf(w: Workspace) {
  const { data, error } = await w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).order("name"); if (error) throw new Error(error.message); return data;
}
