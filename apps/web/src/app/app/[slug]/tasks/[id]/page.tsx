import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Field, PageHeader, Panel, SelectField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { choices, due, PRIORITY, REPEATS, STATUS } from "@/lib/tasks";
import { comment, deleteTask, saveTask, setStatus } from "../actions";
import { activeBrands, getTeam } from "../data";
import { TaskFields } from "../fields";
export const metadata = { title: "Task" };
export default async function TaskPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: t } = await w.db.from("tasks").select("*, brands(name), leads(id, name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!t) notFound();
  const [brands, team, history] = await Promise.all([activeBrands(w), getTeam(w), w.db.from("task_activities").select("*").eq("task_id", id).order("id", { ascending: false }).limit(200)]); if (history.error) throw new Error(history.error.message);
  const edit = w.can("tasks.edit"), act = edit || t.assigned_to === w.user.id; const d = due(t.due_day, indiaDay(new Date())); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="task" value={t.id} /></>;
  const who = (u: string | null) => (u ? team.name(u) : "An automation"); const status = (k: unknown) => STATUS[k as keyof typeof STATUS];
  const words = (a: { kind: string; meta: unknown }) => { const m = a.meta as Record<string, string | null>; return a.kind === "created" ? "Task added" : a.kind === "status" ? `Moved to ${status(m.to)}` : a.kind === "assigned" ? (m.to ? `Given to ${team.name(m.to)}` : "Taken off everyone’s list") : a.kind === "edited" ? "Details changed" : "Comment"; };
  const fact = (k: string, v: React.ReactNode) => v && <div><dt className="text-muted">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>;
  return (
    <><Link href={`/app/${slug}/tasks`} className="text-sm font-semibold text-link">Tasks</Link>
      <div className="mt-2"><PageHeader title={t.title} action={<Badge tone={t.status === "done" ? "good" : t.status === "doing" ? "warn" : "neutral"}>{status(t.status)}</Badge>} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">
          <Panel title="Details">
            {t.details && <p className="mb-5 text-sm break-words whitespace-pre-line">{t.details}</p>}
            <dl className="grid gap-4 text-sm sm:grid-cols-2">{fact("Who does it", team.name(t.assigned_to))}{fact("Due", d && <span className={d.late && t.status !== "done" ? "font-semibold text-danger" : ""}>{d.text}</span>)}{fact("Brand", t.brands?.name ?? (t.brand_id ? null : "Whole company"))}{fact("Lead", t.leads && <Link href={`/app/${slug}/modules/crm/${t.leads.id}`} className="font-semibold text-link">{t.leads.name}</Link>)}{fact("Priority", PRIORITY[t.priority as keyof typeof PRIORITY])}{fact("Repeats", t.repeats !== "none" && REPEATS[t.repeats as keyof typeof REPEATS])}{fact("Added by", t.made_by === "automation" ? "An automation" : t.created_by ? team.name(t.created_by) : "Someone who left")}</dl>
            {edit && <details className="mt-5 border-t pt-4"><summary className="text-sm font-semibold text-link">Edit task</summary><ActionForm key={t.version} action={saveTask} className="mt-4">{hidden}<input type="hidden" name="version" value={t.version} />{t.lead_id && <input type="hidden" name="brand" value={t.brand_id ?? ""} />}<TaskFields v={t} brands={brands} people={team.options} locked={Boolean(t.lead_id)} /><div className="mt-5"><Submit size="sm">Save task</Submit></div></ActionForm></details>}
          </Panel>
          <Panel title="Comments and history">
            {act && <ActionForm action={comment} resetOnOk className="mb-6 space-y-3 border-b pb-6">{hidden}<Field label="Comment" htmlFor="body"><textarea id="body" name="body" rows={3} maxLength={2000} className="field" /></Field><Submit size="sm">Add comment</Submit></ActionForm>}
            <ol className="space-y-5 text-sm">{history.data!.map((a) => <li key={a.id} className="border-l-2 pl-4"><p className="font-medium break-words">{words(a)}</p>{a.body && <p className="mt-1 break-words whitespace-pre-line">{a.body}</p>}<p className="mt-1 text-muted">{dateTime(a.created_at)}, {who(a.actor_user_id)}</p></li>)}</ol>
          </Panel>
        </div>
        {act && <div className="grid gap-5"><Panel title="Status"><ActionForm key={t.status} action={setStatus} className="space-y-3">{hidden}<SelectField label="Where it is" name="status" defaultValue={t.status} options={choices(STATUS)} /><Submit size="sm">Change status</Submit></ActionForm></Panel>
          {edit && <ActionForm action={deleteTask} confirm="Delete this task and its comments for good?">{hidden}<Submit size="sm" variant="danger">Delete this task</Submit></ActionForm>}</div>}
      </div></>
  );
}
