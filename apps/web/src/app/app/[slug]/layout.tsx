import type { Metadata } from "next";
import Link from "next/link";
import { Submit } from "@/components/form";
import { Shell, type NavGroup } from "@/components/shell";
import { WatchNotices } from "@/components/watch-notices";
import { Notice } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { date } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { canSee } from "./media/data";
import { signOut } from "../../(auth)/actions";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const w = await getWorkspace((await params).slug); return { title: { default: w.tenant.name, template: `%s | ${w.tenant.name}` }, robots: { index: false } }; }
export default async function WorkspaceLayout({ children, params }: P & { children: React.ReactNode }) {
  const w = await getWorkspace((await params).slug); const base = `/app/${w.tenant.slug}`;
  const { data: sub } = await w.db.from("subscriptions").select("status, trial_ends_at, grace_ends_at, current_period_end, cancel_at_period_end").eq("tenant_id", w.tenant.id).maybeSingle();
  const review = (w.can("creative.view") && w.feature("module.poster_design")?.has_access) || (w.can("social.view") && w.feature("module.social")?.has_access) || (w.can("creative.view") && w.feature("module.video_studio")?.has_access) || ((w.can("email.manage") || w.can("approvals.decide")) && w.feature("module.email")?.has_access) || ["meta_ads", "google_ads"].some((k) => w.can(`${k}.view`) && w.feature(`module.${k}`)?.has_access);
  const { count: pending } = review ? await w.db.from("approvals").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("status", "pending") : { count: 0 };
  const [answers, notices, mine] = await Promise.all([w.db.from("support_tickets").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("created_by", w.user.id).eq("status", "waiting"), w.db.from("notifications").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).is("read_at", null), w.db.from("tasks").select("id", { count: "exact", head: true }).eq("tenant_id", w.tenant.id).eq("assigned_to", w.user.id).neq("status", "done").lte("due_day", indiaDay(new Date()))]);
  const blocked = w.entitlements.some((e) => ["suspended", "subscription_expired"].includes(e.state));
  const groups: NavGroup[] = [
    { items: [{ href: base, label: "Dashboard" }, { href: `${base}/notifications`, label: "Notifications", count: notices.count ?? 0 }, { href: `${base}/calendar`, label: "Calendar" }, { href: `${base}/tasks`, label: "Tasks", count: mine.count ?? 0 }, { href: `${base}/brands`, label: "Brands and projects" }, ...(canSee(w) ? [{ href: `${base}/media`, label: "Media library" }] : []), ...(review ? [{ href: `${base}/approvals`, label: "Approvals", count: pending ?? 0 }] : []), { href: `${base}/team`, label: "Team" }] },
    { title: "Marketing", items: w.entitlements.filter((e) => e.category === "module").map((e) => ({ href: `${base}/modules/${e.feature_key.replace("module.", "")}`, label: e.name, locked: !e.has_access })) },
    { title: "Account", items: [{ href: `${base}/usage`, label: "Usage" }, ...(w.can("billing.view") ? [{ href: `${base}/billing`, label: "Subscription and billing" }] : []), ...(w.can("audit.view") ? [{ href: `${base}/activity`, label: "Activity log" }] : []), { href: `${base}/settings`, label: "Settings" }, { href: `${base}/support`, label: "Help and support", count: answers.count ?? 0 }] },
  ];
  const billing = w.can("billing.manage") && <Link href={`${base}/billing`} className="font-semibold underline">Open billing</Link>;
  return (
    <Shell groups={groups} search={w.tenant.slug} brand={<Link href="/app?all=1" className="block min-w-0"><span className="block truncate font-bold">{w.tenant.name}</span><span className="text-xs text-muted">Switch workspace</span></Link>}
      footer={<form action={signOut} className="border-t pt-4"><p className="truncate px-3 text-xs text-muted">{w.user.email}</p><Submit variant="ghost" size="sm">Log out</Submit></form>}>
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
