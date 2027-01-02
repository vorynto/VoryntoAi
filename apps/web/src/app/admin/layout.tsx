import { Submit } from "@/components/form";
import { MenuLink, Shell } from "@/components/shell";
import { getCatalog } from "@/lib/catalog";
import { humanize } from "@/lib/format";
import { getStaff } from "@/lib/session";
import { signOut } from "../(auth)/actions";
export const metadata = { title: { default: "Super Admin", template: "%s | Super Admin" }, robots: { index: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getStaff();
  const { branding } = (await getCatalog()).settings;
  const items = ([["/admin", "Overview", "companies.view", "analytics"], ["/admin/companies", "Companies", "companies.view", "billing"], ["/admin/plans", "Subscription Plans", "plans.view", "landing"], ["/admin/addons", "Add-ons", "plans.view", "creative"], ["/admin/finance", "Finance & Payments", "finance.view", "rupee"], ["/admin/operations", "Provisioning", "provisioning.manage", "social"], ["/admin/ai", "AI Models & Providers", "ai.manage", "command"], ["/admin/agents", "AI Agents", "ai.manage", "automation"], ["/admin/knowledge", "Global Knowledge", "knowledge.manage", "calendar"], ["/admin/playbooks", "Industry Playbooks", "knowledge.manage", "google"], ["/admin/templates", "Creative Templates", "knowledge.manage", "creative"], ["/admin/help", "Help articles", "help.manage", "landing"], ["/admin/website", "Website CMS", "website.edit", "calendar"], ["/admin/leads", "Website Leads", "leads.view", "crm"], ["/admin/pages", "Reported Pages", "pages.review", "landing"], ["/admin/support", "Support Tickets", "support.manage", "support"], ["/admin/system", "System Health", "system.view", "analytics"], ["/admin/audit", "Audit Logs", "audit.view", "tasks"], ["/admin/settings", "Platform Settings", "settings.manage", "settings"]] as const).filter((i) => s.can(i[2])).map(([href, label, , icon]) => ({ href, label, icon }));
  return <Shell product={branding.product_name} home="/admin" who={{ name: "Vorynto Platform", note: humanize(s.role) }} groups={[{ title: "Platform", items }]} person={s.user.email ?? "?"} menu={<><p className="truncate px-2.5 pb-1 text-xs text-muted">{s.user.email}</p><MenuLink href="/account/security">Sign-in security</MenuLink><MenuLink href="/app?all=1">Your workspaces</MenuLink><MenuLink href="/">Public website</MenuLink><form action={signOut} className="border-t pt-2"><Submit variant="ghost" size="sm">Log out</Submit></form></>}>{children}</Shell>;
}
