import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, Logo, StatusBadge } from "@/components/ui";
import { ThemeToggle } from "@/components/theme";
import { Submit } from "@/components/form";
import { getCatalog } from "@/lib/catalog";
import type { StepState } from "@/lib/second-step";
import { requireUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
export const metadata = { title: "Your workspaces", robots: { index: false } };
export default async function Workspaces({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const user = await requireUser(); const db = await userClient();
  const [{ data }, { data: staff }, { settings }, { data: step }] = await Promise.all([
    db.from("tenant_memberships").select("tenants(id, name, slug, status)").eq("user_id", user.id).eq("status", "active"),
    db.from("platform_staff").select("role").eq("user_id", user.id).maybeSingle(), getCatalog(), db.rpc("second_step_state")]);
  // Workspaces that need a second sign-in step stay hidden until it is set up. Opening one explains that.
  const list = [...(data ?? []).map((m) => m.tenants).filter((t) => t !== null), ...((step as StepState | null)?.workspaces ?? []).map((t) => ({ ...t, id: t.slug, status: "active" }))].filter((t, i, all) => all.findIndex((x) => x.slug === t.slug) === i);
  if (!(await searchParams).all) { if (list.length === 1 && !staff) redirect(`/app/${list[0]!.slug}`); if (!list.length && staff) redirect("/admin"); }
  return (
    <div className="mx-auto max-w-lg px-5 py-14"><div className="flex items-center justify-between"><Logo name={settings.branding.product_name} /><ThemeToggle /></div><h1 className="mt-10 text-2xl">{list.length ? "Your workspaces" : "You don’t have a workspace yet"}</h1>
      {!list.length && <p className="mt-2 text-muted">Choose a plan to create one. If a colleague invited you, open the link in their email.</p>}
      <ul className="mt-5 space-y-2">{list.map((t) => <li key={t.id}><Link href={`/app/${t.slug}`} className="flex items-center justify-between rounded-[15px] border bg-surface px-5 py-4 font-semibold hover:border-brand">{t.name}{t.status !== "active" && <StatusBadge status={t.status} />}</Link></li>)}
        {staff && <li><Link href="/admin" className="block rounded-[15px] border bg-surface px-5 py-4 font-semibold hover:border-brand">Super Admin portal</Link></li>}</ul>
      <div className="mt-6 flex flex-wrap gap-3"><ButtonLink href="/pricing" variant={list.length ? "secondary" : "primary"}>{list.length ? "Create another workspace" : "See plans"}</ButtonLink><ButtonLink href="/account/security" variant="ghost">Sign-in security</ButtonLink><form action={signOut}><Submit variant="ghost">Log out</Submit></form></div></div>
  );
}
