"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { isDay } from "@/lib/calendar";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
/* The database checks who may see, change and be given each task. */
export async function saveTask(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const task = id(d, "task"), lead = id(d, "lead"), day = str(d, "due"); if (day && !isDay(day)) return { error: "Choose a real date." };
  const { error } = await w.db.rpc("save_task", { p_tenant: w.tenant.id, p_task: task as string, p_version: Number(str(d, "version")) || 0, p_brand: id(d, "brand") as string, p_title: str(d, "title"), p_details: str(d, "details"), p_priority: str(d, "priority") || "normal", p_due: (day || null) as string, p_repeats: str(d, "repeats") || "none", p_assign_to: id(d, "assigned_to") as string, p_lead: lead as string });
  if (error) return { error: errorMessage(error) }; after(() => dispatchEmails()); refresh(w.tenant.slug);
  if (task) return { ok: "Saved." }; redirect(`/app/${w.tenant.slug}/${lead ? `modules/crm/${lead}` : "tasks"}`);
}
export async function setStatus(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_task_status", { p_task: str(d, "task"), p_status: str(d, "status") }); if (error) return { error: errorMessage(error) }; after(() => dispatchEmails()); refresh(w.tenant.slug); return undefined;
}
export async function comment(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("comment_on_task", { p_task: str(d, "task"), p_body: str(d, "body") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Added." };
}
export async function deleteTask(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_task", { p_task: str(d, "task") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/tasks`);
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
