import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { shortcut } from "./nav";
import { userClient } from "./supabase/server";

export const getUser = cache(async () => (await (await userClient()).auth.getUser()).data.user);
export async function requireUser() {
  return (await getUser()) ?? redirect("/login");
}

export type Entitlement = {
  feature_key: string; name: string; description: string; category: string; limit_type: string; unit: string; release_status: string; requires_feature: string | null;
  state: "included" | "trial" | "limit_reached" | "addon_required" | "upgrade_required" | "not_included" | "suspended" | "subscription_expired";
  has_access: boolean; can_consume: boolean; is_unlimited: boolean; limit_value: number | null; consumed: number; reserved: number; remaining: number | null;
  period_start: string; resets_at: string | null; sort_order: number;
};

/** Everything a workspace page needs to decide what to show. The database repeats every check on write. */
export const getWorkspace = cache(async (slug: string) => {
  const user = await requireUser();
  const db = await userClient();
  const { data: tenant } = await db.from("tenants").select("*").eq("slug", slug).maybeSingle();
  if (!tenant) {
    // The design's short addresses, such as /app/crm, open that page in the workspace joined last.
    const page = shortcut(slug); if (page === null) notFound();
    const { data: mine } = await db.from("tenant_memberships").select("tenants(slug)").eq("user_id", user.id).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
    redirect(mine?.tenants ? `/app/${mine.tenants.slug}${page && `/${page}`}` : "/app");
  }
  const { data: membership } = await db.from("tenant_memberships").select("*, roles(name)").eq("tenant_id", tenant.id).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!membership) notFound();
  const [ent, perms, all] = await Promise.all([
    db.rpc("get_entitlements", { p_tenant: tenant.id }),
    membership.role_id ? db.from("role_permissions").select("permission_key").eq("role_id", membership.role_id) : Promise.resolve({ data: [] }),
    membership.is_owner ? db.from("permissions").select("key") : Promise.resolve({ data: [] }),
  ]);
  if (ent.error) throw new Error(ent.error.message);
  const entitlements = ent.data as unknown as Entitlement[];
  const permissions = new Set([...(perms.data ?? []).map((p) => p.permission_key), ...(all.data ?? []).map((p) => p.key)]);
  return {
    user, db, tenant, membership, entitlements,
    feature: (key: string) => entitlements.find((e) => e.feature_key === key),
    can: (permission: string) => permissions.has(permission),
    permissions,
  };
});
export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;

export const getStaff = cache(async () => {
  const user = await requireUser();
  const db = await userClient();
  const { data: staff } = await db.from("platform_staff").select("role").eq("user_id", user.id).maybeSingle();
  if (!staff) notFound();
  const { data } = await db.from("platform_role_permissions").select("permission").eq("role", staff.role);
  const permissions = new Set((data ?? []).map((p) => p.permission));
  return { user, db, role: staff.role, can: (p: string) => staff.role === "super_admin" || permissions.has(p) };
});
export async function requireStaff(permission: string) {
  const s = await getStaff();
  if (!s.can(permission)) notFound();
  return s;
}
