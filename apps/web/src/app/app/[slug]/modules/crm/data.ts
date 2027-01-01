import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/session";
export type Stage = { id: string; name: string; kind: string };
/** The workspace, if this person may use the lead module, and hold this permission where a page needs one. */
export async function crm(slug: string, permission = "leads.view") {
  const w = await getWorkspace(slug); if (!w.feature("module.crm")?.has_access || !w.can("leads.view") || !w.can(permission)) notFound(); return w;
}
export async function getStages(w: Workspace): Promise<Stage[]> {
  const { data, error } = await w.db.from("lead_stages").select("id, name, kind").eq("tenant_id", w.tenant.id).order("sort_order"); if (error) throw new Error(error.message); return data;
}
export async function getBrands(w: Workspace) {
  const { data, error } = await w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"); if (error) throw new Error(error.message); return data;
}
/** Everyone's name, and who may be given leads. The database checks again, including brand access. */
export async function getPeople(w: Workspace) {
  const [m, p] = await Promise.all([
    w.db.from("tenant_memberships").select("user_id, is_owner, role_id, status, profiles(full_name, email)").eq("tenant_id", w.tenant.id),
    w.db.from("role_permissions").select("role_id").eq("tenant_id", w.tenant.id).eq("permission_key", "leads.edit")]);
  if (m.error ?? p.error) throw new Error((m.error ?? p.error)!.message);
  const roles = new Set(p.data!.map((r) => r.role_id));
  const all = m.data!.map((x) => ({ id: x.user_id, name: x.profiles?.full_name || x.profiles?.email || "A teammate", holds: x.status === "active" && (x.is_owner || roles.has(x.role_id ?? "")) })).sort((a, b) => a.name.localeCompare(b.name));
  return { name: (id: string | null) => (id ? (all.find((x) => x.id === id)?.name ?? "Someone who left") : "Nobody"), options: all.filter((x) => x.holds).map((x) => ({ value: x.id, label: x.id === w.user.id ? `${x.name} (you)` : x.name })) };
}
/** Scores of the leads on a page. Null when this database has none yet. */
export async function scoresOf(w: Workspace, ids: string[]): Promise<Map<string, number> | null> {
  const { data, error } = await w.db.from("lead_scores").select("lead_id, score").eq("tenant_id", w.tenant.id).in("lead_id", ids); if (error) { if (error.code === "PGRST205") return null; throw new Error(error.message); }
  return new Map(data.map((x) => [x.lead_id, x.score]));
}
