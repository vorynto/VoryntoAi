import "server-only";
import type { Workspace } from "@/lib/session";
export const OPEN_FIELDS = "id, title, status, priority, due_day, repeats, assigned_to, made_by, completed_at, brands(name), leads(id, name), task_steps(done)";
/** Everyone in the workspace, for names and for choosing who does something. */
export async function getTeam(w: Workspace) {
  const { data, error } = await w.db.from("tenant_memberships").select("user_id, status, profiles(full_name, email)").eq("tenant_id", w.tenant.id); if (error) throw new Error(error.message);
  const all = data.map((m) => ({ id: m.user_id, name: m.profiles?.full_name || m.profiles?.email || "A teammate", active: m.status === "active" })).sort((a, b) => a.name.localeCompare(b.name));
  return { name: (id: string | null) => (id ? (all.find((x) => x.id === id)?.name ?? "Someone who left") : "Nobody"), options: all.filter((x) => x.active).map((x) => ({ value: x.id, label: x.id === w.user.id ? `${x.name} (you)` : x.name })) };
}
export async function activeBrands(w: Workspace) { const { data, error } = await w.db.from("brands").select("id, name").eq("tenant_id", w.tenant.id).eq("status", "active").order("name"); if (error) throw new Error(error.message); return data; }
