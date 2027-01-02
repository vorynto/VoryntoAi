import type { Metadata } from "next";
import Link from "next/link";
import { Submit } from "@/components/form";
import { MenuLink, Shell, type NavGroup } from "@/components/shell";
import { WatchNotices } from "@/components/watch-notices";
import { Notice } from "@/components/ui";
import { getCatalog } from "@/lib/catalog";
import { lookStyle } from "@/lib/look";
import { moduleOf, MODULES } from "@/lib/nav";
import { indiaDay } from "@/lib/calendar";
import { date } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { canSee } from "./media/data";
import { signOut } from "../../(auth)/actions";
const order = (key: string) => { const n = Object.keys(MODULES).indexOf(key.replace("module.", "")); return n < 0 ? 99 : n; };
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const w = await getWorkspace((await params).slug); return { title: { default: w.tenant.name, template: `%s | ${w.tenant.name}` }, robots: { index: false } }; }
export default async function WorkspaceLayout({ children, params }: P & { children: React.ReactNode }) {
  const w = await getWorkspace((await params).slug); const base = `/app/${w.tenant.slug}`;
  const { data: sub } = await w.db.from("subscriptions").select("status, trial_ends_at, grace_ends_at, current_period_end, cancel_at_period_end").eq("tenant_id", w.tenant.id).maybeSingle();
  const review = (w.can("creative.view") && w.feature("module.poster_design")?.has_access) || (w.can("social.view") && w.feature("module.social")?.has_access) || (w.can("creative.view") && w.feature("module.video_studio")?.has_access) || ((w.can("email.manage") || w.can("approvals.decide")) && w.feature("module.email")?.has_access) || ["meta_ads", "google_ads"].some((k) => w.can(`${k}.view`) && w.feature(`module.${k}`)?.has_access);
  const { count: pending } = review ? await w.db.from("approvals").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("status", "pending") : { count: 0 };
  const [answers, notices, mine] = await Promise.all([w.db.from("support_tickets").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("created_by", w.user.id).eq("status", "waiting"), w.db.from("notifications").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).is("read_at", null), w.db.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("assigned_to", w.user.id).neq("status", "done").lte("due_day", indiaDay(new Date()))]);
  const blocked = w.entitlements.some((e) => ["suspended", "subscription_expired"].includes(e.state));
  const mods = w.entitlements.filter((e) => e.category === "module"), command = mods.find((e) => e.feature_key === "module.command_center"), { branding } = (await getCatalog()).settings;
  const groups: NavGroup[] = [
    { title: "Workspace", items: [{ href: base, label: "Overview", icon: "analytics" }, ...(command ? [{ href: `${base}/modules/command_center`, label: "AI Command Center", icon: "command" as const, locked: !command.has_access }] : []), ...(w.can("tasks.view") ? [{ href: `${base}/strategy`, label: "Marketing Strategy", icon: "google" as const }] : []), { href: `${base}/playbook`, label: "Industry Playbook", icon: "landing" as const }] },
    { title: "Marketing", items: mods.filter((e) => e !== command).sort((a, b) => order(a.feature_key) - order(b.feature_key)).map((e) => { const m = moduleOf(e.feature_key); return { href: `${base}/modules/${e.feature_key.replace("module.", "")}`, label: m.label || e.name, icon: m.icon, locked: !e.has_access }; }) },
    { title: "Operations", items: [{ href: `${base}/brands`, label: "Brands & projects", icon: "social" }, ...(canSee(w) ? [{ href: `${base}/media`, label: "Media Library", icon: "media" as const }] : []), { href: `${base}/calendar`, label: "Content Calendar", icon: "calendar" }, ...(review ? [{ href: `${base}/approvals`, label: "Approvals", icon: "check" as const, count: pending ?? 0 }] : []), { href: `${base}/tasks`, label: "Tasks & Team", icon: "tasks", count: mine.count ?? 0 }, { href: `${base}/team`, label: "Staff & Roles", icon: "crm" }, ...(command?.has_access ? [{ href: `${base}/modules/command_center/facts`, label: "Knowledge Base", icon: "landing" as const }] : []), { href: `${base}/integrations`, label: "Integrations", icon: "integrations" }, ...(w.can("billing.view") ? [{ href: `${base}/billing`, label: "Subscription & Billing", icon: "billing" as const }] : [])] },
    { title: "Account", items: [{ href: `${base}/addons`, label: "Add-on Marketplace", icon: "plus" }, { href: `${base}/usage`, label: "Usage", icon: "google" }, ...(w.can("audit.view") ? [{ href: `${base}/activity`, label: "Activity log", icon: "tasks" as const }] : []), { href: `${base}/support`, label: "Support", icon: "support", count: answers.count ?? 0 }, { href: `${base}/settings`, label: "Settings", icon: "settings" }] },
  ];
  const billing = w.can("billing.manage") && <Link href={`${base}/billing`} className="font-semibold underline">Open billing</Link>;
  return (
    <Shell product={branding.product_name} look={w.look && { name: w.look.name, style: lookStyle(w.look.colour), logo: w.look.logo ? `/api/looks/${w.tenant.id}?v=${w.look.logo.slice(-12, -4)}` : undefined }} home={base} who={{ name: w.tenant.name, note: w.membership.is_owner ? "Company owner" : (w.membership.roles?.name ?? "Workspace"), href: "/app?all=1" }} groups={groups} search={w.tenant.slug} alerts={{ href: `${base}/notifications`, count: notices.count ?? 0 }} person={w.user.email ?? "?"}
      menu={<><p className="truncate px-2.5 pb-1 text-xs text-muted">{w.user.email}</p><MenuLink href={`${base}/notifications`}>Notifications</MenuLink><MenuLink href={`${base}/team`}>Staff & roles</MenuLink><MenuLink href={`${base}/settings`}>Workspace settings</MenuLink><MenuLink href="/account/security">Sign-in security</MenuLink><MenuLink href="/app?all=1">Switch workspace</MenuLink>{!w.look && <MenuLink href="/">Public website</MenuLink>}<form action={signOut} className="border-t pt-2"><Submit variant="ghost" size="sm">Log out</Submit></form></>}>
      <div className="mb-6 space-y-3 empty:hidden print:hidden">
        {w.tenant.status !== "active" ? <Notice tone="danger" title="This workspace is suspended">You can view everything but not make changes. <Link href={`${base}/support`} className="font-semibold underline">Contact support</Link></Notice>
          : blocked ? <Notice tone="danger" title="This workspace is read-only">The subscription has ended. Your data is safe. {billing || "Ask your company owner to renew."}</Notice>
          : sub?.status === "past_due" || sub?.status === "grace_period" ? <Notice tone="warn" title="Payment is due">Renew by {date(sub.grace_ends_at)} to avoid interruption. {billing}</Notice>
          : sub?.status === "trialing" ? <Notice>Your trial ends on {date(sub.trial_ends_at)}. {billing}</Notice>
          : sub?.cancel_at_period_end ? <Notice tone="warn">Your subscription ends on {date(sub.current_period_end)}. {billing}</Notice> : null}
      </div>
      <WatchNotices slug={w.tenant.slug} unread={notices.count ?? 0} />
      {children}
    </Shell>
  );
}
