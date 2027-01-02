import { ActionForm, Submit } from "@/components/form";
import { cx, Empty, PageHeader, Panel, Table } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { describeNotice, NOTICE_KINDS } from "@/lib/notices";
import { getWorkspace } from "@/lib/session";
import { markRead, saveNoticeSettings } from "./actions";
export const metadata = { title: "Notifications" };
export default async function Notifications({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const slug = w.tenant.slug;
  const [list, settings] = await Promise.all([w.db.from("notifications").select("id, event, data, read_at, created_at").eq("tenant_id", w.tenant.id).order("id", { ascending: false }).limit(100), w.db.from("notification_settings").select("kind, in_app, email, push").eq("tenant_id", w.tenant.id)]);
  if (list.error ?? settings.error) throw new Error((list.error ?? settings.error)!.message); const unread = list.data!.some((n) => !n.read_at);
  const box = (name: string, label: string, on: boolean) => <input type="checkbox" name={name} aria-label={label} defaultChecked={on} className="size-4" />;
  return (
    <><PageHeader title="Notifications" action={unread && <ActionForm action={markRead}><input type="hidden" name="slug" value={slug} /><Submit variant="secondary">Mark all as read</Submit></ActionForm>} />
      <div className="grid gap-5">
        {list.data!.length === 0 ? <Empty title="Nothing yet">New leads, tasks and approvals for you will appear here.</Empty>
          : <Panel><ul className="-my-2 divide-y text-sm">{list.data!.map((n) => { const d = describeNotice(n.event, n.data); return <li key={n.id}><a href={`/api/notifications?workspace=${slug}&open=${n.id}`} className="flex gap-3 py-3 hover:text-link"><span className={cx("mt-1.5 size-2 shrink-0 rounded-full", !n.read_at && "bg-brand")}>{!n.read_at && <span className="sr-only">New</span>}</span><span className="min-w-0 flex-1"><span className={cx("block break-words", !n.read_at && "font-semibold")}>{d.text}</span>{d.detail && <span className="mt-0.5 block break-words text-muted">{d.detail}</span>}<span className="mt-0.5 block text-muted">{dateTime(n.created_at)}</span></span></a></li>; })}</ul></Panel>}
        <Panel title="What you’re told about" description="Only for you. Your phone needs our app, with you signed in. Notices about payments and your plan always reach the owner."><ActionForm action={saveNoticeSettings}><input type="hidden" name="slug" value={slug} />
          <Table head={["About", "Here", "By email", "On your phone"]}>{Object.entries(NOTICE_KINDS).map(([k, [name, what]]) => { const s = settings.data!.find((x) => x.kind === k); return <tr key={k}><td><span className="font-medium">{name}</span><span className="block text-muted">{what}</span></td><td>{box(`${k}-app`, `${name}, here`, s?.in_app ?? true)}</td><td>{box(`${k}-email`, `${name}, by email`, s?.email ?? true)}</td><td>{box(`${k}-push`, `${name}, on your phone`, s?.push ?? true)}</td></tr>; })}</Table>
          <div className="mt-4"><Submit size="sm">Save choices</Submit></div></ActionForm></Panel>
      </div></>
  );
}
