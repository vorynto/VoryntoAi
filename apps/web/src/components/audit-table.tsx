import { ButtonLink, Empty, Table } from "./ui";
import { dateTime, humanize } from "@/lib/format";
type Row = { id: number; action: string; actor_type: string; actor_user_id: string | null; created_at: string; metadata: unknown };
const brief = (m: unknown) => { const s = JSON.stringify(m); return s === "{}" ? "" : s.length > 140 ? `${s.slice(0, 140)}…` : s; };
export function AuditTable({ rows, people, path }: { rows: Row[]; people: { id: string; full_name: string; email: string }[]; path: string }) {
  if (!rows.length) return <Empty title="Nothing here yet" />;
  const who = (r: Row) => { const p = people.find((x) => x.id === r.actor_user_id); return r.actor_type === "platform_staff" ? "Support staff" : r.actor_type === "user" ? p?.full_name || p?.email || "Former member" : humanize(r.actor_type); };
  return <><Table head={["When", "Who", "What", "Details"]}>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{dateTime(r.created_at)}</td><td className="whitespace-nowrap">{who(r)}</td><td className="whitespace-nowrap font-medium">{humanize(r.action)}</td><td className="min-w-64 text-xs break-all text-muted">{brief(r.metadata)}</td></tr>)}</Table>{rows.length === 50 && <div className="mt-4"><ButtonLink variant="secondary" size="sm" href={`${path}?before=${rows.at(-1)!.id}`}>Older entries</ButtonLink></div>}</>;
}
