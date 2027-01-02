"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { refresh, str, ws } from "@/lib/action";
import type { Draft, Outcome } from "@/lib/automations";
import type { Json } from "@/lib/database.types";
import { errorMessage } from "@/lib/errors";
import { getWorkspace } from "@/lib/session";
export type Saved = { error: string; id?: string; version?: number } | { id: string; version: number; test?: Outcome[]; error?: undefined };
/** Saves the draft, then turns it on or tries it out if asked. The database checks every step. */
export async function saveAutomation(slug: string, at: { id: string; version: number } | null, d: Draft, then: "on" | "test" | null, lead: string | null): Promise<Saved> {
  const w = await getWorkspace(slug); const { data: id, error } = await w.db.rpc("save_automation", { p_tenant: w.tenant.id, p_automation: (at?.id ?? null) as string, p_version: at?.version ?? 0, p_name: d.name, p_brand: d.brand as string, p_trigger: d.trigger, p_config: d.config as Json, p_steps: d.steps as Json });
  if (error) return { error: errorMessage(error) }; const now = { id, version: at ? at.version + 1 : 1 };
  if (then === "on") { const r = await w.db.rpc("turn_on_automation", { p_automation: id, p_version: now.version }); if (r.error) return { error: `Saved, but not turned on. ${errorMessage(r.error)}`, ...now }; }
  if (then === "test") { const r = await w.db.rpc("test_automation", { p_automation: id, p_lead: lead as string }); if (r.error) return { error: errorMessage(r.error), ...now }; return { ...now, test: (r.data as Outcome[]).map((o) => (o.result === "failed" ? { ...o, why: errorMessage({ message: o.why }) } : o)) }; }
  refresh(slug); return now;
}
export async function turnOff(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("turn_off_automation", { p_automation: str(d, "id") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined; }
export async function restore(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("restore_automation", { p_automation: str(d, "id"), p_from: str(d, "from") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/automation/${str(d, "id")}?restored=${Date.now()}`); }
export async function remove(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("delete_automation", { p_automation: str(d, "id") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/automation`); }
/* Other systems. Each call checks the right to take leads out, for every brand. */
export async function saveSystem(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("save_webhook", { p_tenant: w.tenant.id, p_webhook: (str(d, "webhook") || null) as string, p_name: str(d, "name"), p_url: str(d, "url") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved. Send a test to check that it arrives." }; }
export async function testSystem(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("test_webhook", { p_webhook: str(d, "webhook") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Sent. The result appears below." }; }
export async function showKey(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { data, error } = await w.db.rpc("webhook_secret", { p_webhook: str(d, "webhook") }); return error ? { error: errorMessage(error) } : { ok: `Signing key: ${data}` }; }
export async function deleteSystem(_: ActionState, d: FormData): Promise<ActionState> { const w = await ws(d); const { error } = await w.db.rpc("delete_webhook", { p_webhook: str(d, "webhook") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined; }
