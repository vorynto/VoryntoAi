import Link from "next/link";
import { Badge, cx, Empty, PageHeader, Panel } from "@/components/ui";
import { dateTime, number } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { CATEGORY, replyDue, STATUS } from "@/lib/support";
export const metadata = { title: "Support tickets" };
const VIEWS = { open: "Needs a reply", mine: "Mine", waiting: "Waiting for customer", done: "Solved and closed" } as const;
const time = (min: number) => (min < 60 ? `${min} min` : min < 2880 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} days`);
export default async function Tickets({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const s = await requireStaff("support.manage"); const q = (await searchParams).show ?? ""; const show = Object.hasOwn(VIEWS, q) ? (q as keyof typeof VIEWS) : "open";
  let list = s.db.from("support_tickets").select("id, number, subject, category, priority, status, has_priority, assigned_to, reply_due_at, last_message_at, rating, tenants(name)").limit(100);
  list = show === "open" ? list.eq("status", "open").order("reply_due_at") : show === "mine" ? list.eq("assigned_to", s.user.id).in("status", ["open", "waiting"]).order("reply_due_at") : show === "waiting" ? list.eq("status", "waiting").order("last_message_at") : list.in("status", ["solved", "closed"]).order("last_message_at", { ascending: false });
  const [rows, sum, team] = await Promise.all([list, s.db.rpc("admin_support_summary"), s.db.rpc("admin_support_team")]); const bad = rows.error ?? sum.error ?? team.error; if (bad) throw new Error(bad.message);
  const n = sum.data as Record<string, number | null>; const c = (k: string) => n[k] ?? 0;
  const facts: [string, string, boolean?][] = [["Need a reply", number(c("open"))], ["Late", number(c("late")), c("late") > 0], ["With nobody", number(c("unassigned"))], ["Usual first reply", n.first_reply_minutes === null ? "No replies yet" : time(c("first_reply_minutes"))], ["Replies on time", c("replies") ? `${Math.round(100 * (1 - c("late_replies") / c("replies")))}%` : "No replies yet"], ["Rated good", c("good") + c("bad") ? `${number(c("good"))} of ${number(c("good") + c("bad"))}` : "No ratings yet"]];
  return (
    <><PageHeader title="Support tickets" />
      <Panel><dl className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">{facts.map(([k, v, alert]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className={cx("mt-1 font-semibold", alert && "text-danger")}>{v}</dd></div>)}</dl><p className="mt-4 text-sm text-muted">First replies, times and ratings cover the last 30 days.</p></Panel>
      <nav aria-label="Which tickets" className="my-5 flex flex-wrap gap-1.5">{Object.entries(VIEWS).map(([k, l]) => <Link key={k} href={k === "open" ? "/admin/support" : `/admin/support?show=${k}`} aria-current={k === show ? "page" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", k === show ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{l}</Link>)}</nav>
      <Panel>{rows.data!.length ? <ul className="-my-3 divide-y">{rows.data!.map((t) => { const due = replyDue(t.reply_due_at); return (
        <li key={t.id}><Link href={`/admin/support/${t.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 hover:text-link"><span className="min-w-0"><span className="block font-medium break-words">{t.subject}</span><span className="block text-sm break-words text-muted">{t.number}, {t.tenants?.name}, {CATEGORY[t.category as keyof typeof CATEGORY].toLowerCase()}, {t.assigned_to ? (team.data!.find((x) => x.id === t.assigned_to)?.name ?? "someone who left") : "nobody yet"}</span></span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">{due ? <span className={due.late ? "font-semibold text-danger" : ""}>{due.text}</span> : <span>{dateTime(t.last_message_at)}</span>}{t.priority === "urgent" && <Badge tone="danger">Urgent</Badge>}{t.has_priority && <Badge tone="good">Priority support</Badge>}{t.rating && <Badge tone={t.rating === "good" ? "good" : "warn"}>{t.rating === "good" ? "Rated good" : "Rated not good"}</Badge>}{show !== "open" && <Badge tone={STATUS[t.status]!.tone}>{STATUS[t.status]!.staff}</Badge>}</span></Link></li>); })}</ul>
        : <Empty title="Nothing here">{show === "open" ? "Nobody is waiting for a reply." : "No tickets match."}</Empty>}</Panel></>
  );
}
