import Link from "next/link";
import { Submit } from "@/components/form";
import { Shell } from "@/components/shell";
import { humanize } from "@/lib/format";
import { getStaff } from "@/lib/session";
import { signOut } from "../(auth)/actions";
export const metadata = { title: { default: "Super Admin", template: "%s | Super Admin" }, robots: { index: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getStaff();
  const items = ([["/admin", "Overview", "companies.view"], ["/admin/companies", "Companies", "companies.view"], ["/admin/plans", "Plans and pricing", "plans.view"], ["/admin/finance", "Finance", "finance.view"], ["/admin/operations", "Operations", "provisioning.manage"], ["/admin/ai", "AI providers", "ai.manage"], ["/admin/support", "Support tickets", "support.manage"], ["/admin/help", "Help articles", "help.manage"], ["/admin/website", "Website and blog", "website.edit"], ["/admin/leads", "Website leads", "leads.view"], ["/admin/audit", "Audit log", "audit.view"], ["/admin/settings", "Settings", "settings.manage"]] as const).filter((i) => s.can(i[2])).map(([href, label]) => ({ href, label }));
  return <Shell groups={[{ items }]} brand={<Link href="/admin" className="block font-bold">Super Admin<span className="block text-xs font-normal text-muted">{humanize(s.role)}</span></Link>} footer={<form action={signOut} className="border-t pt-4"><p className="truncate px-3 text-xs text-muted">{s.user.email}</p><Submit variant="ghost" size="sm">Log out</Submit></form>}>{children}</Shell>;
}
