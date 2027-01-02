import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { ImageInput } from "@/components/image-input";
import { MentionBox } from "@/components/mention";
import { Badge, Field, PageHeader, Panel, SelectField } from "@/components/ui";
import { indiaDay } from "@/lib/calendar";
import { dateTime } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { size } from "@/lib/media";
import { choices, due, PRIORITY, REPEATS, STATUS, withNames } from "@/lib/tasks";
import { addSteps, addTaskFile, comment, deleteStep, deleteTask, deleteTaskFile, saveTask, setStatus, setStep } from "../actions";
import { activeBrands, getTeam } from "../data";
import { TaskFields } from "../fields";
export const metadata = { title: "Task" };
export default async function TaskPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: t } = await w.db.from("tasks").select("*, brands(name), leads(id, name)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (!t) notFound();
  const [brands, team, history, steps, files, readers] = await Promise.all([activeBrands(w), getTeam(w), w.db.from("task_activities").select("*").eq("task_id", id).order("id", { ascending: false }).limit(200), w.db.from("task_steps").select("id, title, done").eq("task_id", id).order("created_at"), w.db.from("task_files").select("id, name, mime, bytes, added_by, created_at").eq("task_id", id).order("created_at"), w.db.rpc("task_people", { p_task: id })]); const wrong = history.error ?? steps.error ?? files.error ?? readers.error; if (wrong) throw new Error(wrong.message); const list = steps.data!, done = list.filter((s) => s.done).length;
  const edit = w.can("tasks.edit"), act = edit || t.assigned_to === w.user.id; const d = due(t.due_day, indiaDay(new Date())); const hidden = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="task" value={t.id} /></>;
  const who = (u: string | null) => (u ? team.name(u) : "An automation"); const status = (k: unknown) => STATUS[k as keyof typeof STATUS];
  const words = (a: { kind: string; meta: unknown }) => { const m = a.meta as Record<string, string | null>; return a.kind === "created" ? "Task added" : a.kind === "status" ? `Moved to ${status(m.to)}` : a.kind === "assigned" ? (m.to ? `Given to ${team.name(m.to)}` : "Taken off everyone’s list") : a.kind === "edited" ? "Details changed" : a.kind === "file" ? `Added the file ${m.name}` : a.kind === "file_removed" ? `Removed the file ${m.name}` : "Comment"; };
  const said = (a: { body: string; meta: unknown }) => withNames(a.body, ((a.meta as { mentions?: string[] }).mentions ?? []).map((u) => team.name(u))).map((p, i) => (p.who ? <strong key={i} className="font-semibold text-link">{p.text}</strong> : p.text));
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
          {(act || list.length > 0) && <Panel title="Steps" description={list.length ? `${done} of ${list.length} done.` : "Break the work into smaller parts and tick them off."}>
            {list.length > 0 && <ul className="mb-5 divide-y border-b">{list.map((s) => <li key={s.id} className="flex items-start gap-3 py-2.5 text-sm">
              {act ? <ActionForm action={setStep}>{hidden}<input type="hidden" name="step" value={s.id} /><input type="hidden" name="done" value={s.done ? "no" : "yes"} /><button type="submit" role="checkbox" aria-checked={s.done} aria-label={s.title} className={`grid size-6 place-items-center rounded-md border text-xs font-bold ${s.done ? "border-transparent bg-action text-on-action" : "bg-surface hover:bg-sunken"}`}>{s.done ? "✓" : ""}</button></ActionForm> : <span className="sr-only">{s.done ? "Done:" : "Not done:"}</span>}
              <span className={`min-w-0 flex-1 pt-0.5 break-words ${s.done ? "text-muted line-through" : ""}`}>{s.title}</span>
              {act && <ActionForm action={deleteStep}>{hidden}<input type="hidden" name="step" value={s.id} /><Submit size="sm" variant="ghost" aria-label={`Remove the step ${s.title}`}>Remove</Submit></ActionForm>}</li>)}</ul>}
            {act && list.length < 50 && <ActionForm action={addSteps} resetOnOk className="space-y-3">{hidden}<Field label="New steps" hint="One on each line." htmlFor="steps"><textarea id="steps" name="steps" rows={2} className="field" aria-describedby="steps-hint" /></Field><Submit size="sm" variant="secondary">Add steps</Submit></ActionForm>}
          </Panel>}
          {(act || files.data!.length > 0) && <Panel title="Files" description={files.data!.length ? undefined : "Briefs, pictures and papers this task needs."}>
            {files.data!.length > 0 && <ul className="mb-5 divide-y border-b">{files.data!.map((f) => <li key={f.id} className="flex items-start gap-3 py-2.5 text-sm"><div className="min-w-0 flex-1"><a href={`/api/tasks/files/${f.id}`} target={f.mime === "image/jpeg" ? "_blank" : undefined} rel="noreferrer" className="font-semibold break-words text-link">{f.name}</a><p className="text-muted">{size(f.bytes)}, {team.name(f.added_by)}, {dateTime(f.created_at)}</p></div>
              {(edit || (act && f.added_by === w.user.id)) && <ActionForm action={deleteTaskFile} confirm={`Remove ${f.name} for good?`}>{hidden}<input type="hidden" name="file" value={f.id} /><Submit size="sm" variant="ghost" aria-label={`Remove the file ${f.name}`}>Remove</Submit></ActionForm>}</li>)}</ul>}
            {act && files.data!.length < 20 && <ActionForm action={addTaskFile} resetOnOk className="space-y-3">{hidden}<Field label="Add a file" hint="A picture, PDF, Word, Excel, CSV or text file, up to 4 MB." htmlFor="file"><ImageInput id="file" name="file" required also=".pdf,.docx,.xlsx,.csv,.txt" aria-describedby="file-hint" /></Field><Submit size="sm" variant="secondary" pendingLabel="Uploading…">Add file</Submit></ActionForm>}
          </Panel>}
          <Panel title="Comments and history">
            {act && <ActionForm action={comment} resetOnOk className="mb-6 space-y-3 border-b pb-6">{hidden}<Field label="Comment" hint="Type @ and a name to tell a teammate about it." htmlFor="body"><MentionBox id="body" name="body" maxLength={2000} people={readers.data!.filter((p) => p.user_id !== w.user.id).map((p) => ({ id: p.user_id, name: p.name }))} /></Field><Submit size="sm">Add comment</Submit></ActionForm>}
            <ol className="space-y-5 text-sm">{history.data!.map((a) => <li key={a.id} className="border-l-2 pl-4"><p className="font-medium break-words">{words(a)}</p>{a.body && <p className="mt-1 break-words whitespace-pre-line">{said(a)}</p>}<p className="mt-1 text-muted">{dateTime(a.created_at)}, {who(a.actor_user_id)}</p></li>)}</ol>
          </Panel>
        </div>
        {act && <div className="grid gap-5"><Panel title="Status"><ActionForm key={t.status} action={setStatus} className="space-y-3">{hidden}<SelectField label="Where it is" name="status" defaultValue={t.status} options={choices(STATUS)} /><Submit size="sm">Change status</Submit></ActionForm></Panel>
          {edit && <ActionForm action={deleteTask} confirm="Delete this task and its comments for good?">{hidden}<Submit size="sm" variant="danger">Delete this task</Submit></ActionForm>}</div>}
      </div></>
  );
}
