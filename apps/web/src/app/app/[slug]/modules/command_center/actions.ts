"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { stepDetails, type StepKind } from "@vorynto/poster/plan";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { fromIndia } from "@/lib/calendar";
import { FACT_KINDS } from "@/lib/command";
import { errorMessage } from "@/lib/errors";

/* The database checks permission, brand access, plan and version for every call here. */
const home = (slug: string) => `/app/${slug}/modules/command_center`;
export async function ask(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const { data: command, error } = await w.db.rpc("request_command", { p_tenant: w.tenant.id, p_brand: brand, p_request: str(data, "request"), p_idempotency_key: id(data, "key") ?? randomUUID() });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${command}`);
}
const version = (d: FormData) => Number(str(d, "version")) || 0;
export async function approve(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: r, error } = await w.db.rpc("run_command", { p_command: str(data, "command"), p_version: version(data) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); const { started, problems } = r as { started: number; problems: number };
  return problems ? { error: `${started ? `${started} ${started === 1 ? "step" : "steps"} started. ` : ""}${problems === 1 ? "One step needs" : `${problems} steps need`} your attention. See why next to ${problems === 1 ? "it" : "each one"}.` } : { ok: "Approved." };
}
export async function cancel(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("cancel_command", { p_command: str(data, "command") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Cancelled." };
}
export async function skip(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("skip_command_step", { p_step: str(data, "step"), p_version: version(data), p_skip: str(data, "skip") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function saveStep(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: step } = await w.db.from("command_steps").select("id, kind, details").eq("id", str(data, "step")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!step) return { error: errorMessage({ message: "COMMAND_CLOSED" }) };
  const title = str(data, "title"); if (!title) return { error: "Give the step a name." }; const kind = step.kind as StepKind; const old = step.details as { brief?: object }; const text = (k: string) => str(data, k);
  const words = () => ({ ...old.brief, ...Object.fromEntries(["message", "objective", "language", "offer", "when", "where", "phone", "website"].map((k) => [k, text(k)])) });
  let next: unknown = {};
  if (kind === "poster") next = { format: text("format"), brief: words() };
  else if (kind === "post") { const at = text("at"); const moment = at ? fromIndia(at) : null; if (at && !moment) return { error: "Enter a full date and time." }; next = { channels: data.getAll("channels").map(String), at: moment, brief: words() }; }
  else if (kind === "task") next = { details: text("details"), priority: text("priority"), due: text("due") || null };
  else if (kind === "calendar") { next = { kind: text("kind"), notes: text("notes"), from: text("from"), to: text("to") || text("from") }; }
  const checked = stepDetails[kind].safeParse(next); if (!checked.success) return { error: checked.error.issues[0]!.message };
  if (kind === "calendar" && text("to") && text("to") < text("from")) return { error: errorMessage({ message: "INVALID_ENTRY_DAYS" }) };
  const { error } = await w.db.rpc("save_command_step", { p_step: step.id, p_version: version(data), p_title: title.slice(0, 160), p_details: checked.data });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}

export async function saveFact(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const kind = str(data, "kind"); if (!(kind in FACT_KINDS)) return { error: "Choose what kind of fact this is." }; const fact = id(data, "fact");
  const { error } = await w.db.rpc("save_fact", { p_tenant: w.tenant.id, p_fact: fact as string, p_brand: id(data, "brand") as string, p_kind: kind, p_title: str(data, "title"), p_body: str(data, "body"), p_source: str(data, "source").slice(0, 200) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: fact ? "Saved." : "Added." };
}
export async function confirmFact(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("confirm_fact", { p_fact: str(data, "fact") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function deleteFact(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("delete_fact", { p_fact: str(data, "fact") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
