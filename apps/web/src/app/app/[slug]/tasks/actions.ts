"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { sendNotices } from "@/lib/send-notices";
import { errorMessage } from "@/lib/errors";
import { UploadError } from "@/lib/studio";
import { addFile, readTaskFile, removeStored } from "@/lib/task-files";
import { mentioned } from "@/lib/tasks";
/* The database checks who may see, change and be given each task. */
export async function saveTask(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const task = id(d, "task"), lead = id(d, "lead"), day = str(d, "due"); if (day && !isDay(day)) return { error: "Choose a real date." };
  const { error } = await w.db.rpc("save_task", { p_tenant: w.tenant.id, p_task: task as string, p_version: Number(str(d, "version")) || 0, p_brand: id(d, "brand") as string, p_title: str(d, "title"), p_details: str(d, "details"), p_priority: str(d, "priority") || "normal", p_due: (day || null) as string, p_repeats: str(d, "repeats") || "none", p_assign_to: id(d, "assigned_to") as string, p_lead: lead as string });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug);
  if (task) return { ok: "Saved." }; redirect(`/app/${w.tenant.slug}/${lead ? `modules/crm/${lead}` : "tasks"}`);
}
export async function setStatus(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_task_status", { p_task: str(d, "task"), p_status: str(d, "status") }); if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return undefined;
}
export async function comment(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), body = str(d, "body"); const people = body.includes("@") ? await w.db.rpc("task_people", { p_task: str(d, "task") }) : null; if (people?.error) return { error: errorMessage(people.error) }; const { error } = await w.db.rpc("comment_on_task", { p_task: str(d, "task"), p_body: body, p_mentions: mentioned(body, (people?.data ?? []).map((p) => ({ id: p.user_id, name: p.name })), d.getAll("mention").map(String)) }); if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Added." };
}
export async function deleteTask(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const files = await w.db.from("task_files").select("storage_path").eq("task_id", str(d, "task")); const { error } = await w.db.rpc("delete_task", { p_task: str(d, "task") }); if (error) return { error: errorMessage(error) }; await removeStored(files.data?.flatMap((f) => f.storage_path ?? []) ?? []); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/tasks`);
}
export async function addTaskFile(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); let file; try { file = await readTaskFile(d); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  const wrong = await addFile(w.db, str(d, "task"), w.tenant.id, file); if (wrong) return { error: wrong }; refresh(w.tenant.slug); return { ok: "Added." };
}
export async function deleteTaskFile(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("delete_task_file", { p_file: str(d, "file") }); if (error) return { error: errorMessage(error) }; await removeStored([data]); refresh(w.tenant.slug); return undefined;
}
export async function addSteps(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("add_task_steps", { p_task: str(d, "task"), p_titles: str(d, "steps").split(/\r?\n/) }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Added." };
}
export async function setStep(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_task_step", { p_step: str(d, "step"), p_done: str(d, "done") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function deleteStep(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_task_step", { p_step: str(d, "step") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
