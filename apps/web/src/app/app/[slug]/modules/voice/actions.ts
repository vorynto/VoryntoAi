"use server";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";

/* The database checks permission, brand, plan and the calling rules for every call here. */
const home = (slug: string) => `/app/${slug}/modules/voice`;
const done = (slug: string, error: { message: string; code?: string } | null, ok?: string): ActionState => { if (error) return { error: errorMessage(error) }; refresh(slug); return ok ? { ok } : undefined; };
export async function saveAssistant(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const { error } = await w.db.rpc("save_voice_assistant", { p_tenant: w.tenant.id, p_brand: brand, p_on: str(data, "on") === "on", p_language: str(data, "language"), p_greeting: str(data, "greeting"), p_questions: str(data, "questions").split("\n"), p_closing: str(data, "closing"), p_max_minutes: Number(str(data, "minutes")) || 0, p_days: data.getAll("days").map(Number), p_from: Number(str(data, "from")), p_to: Number(str(data, "to")) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); if (str(data, "new")) redirect(home(w.tenant.slug)); return { ok: "Saved. The next call will use this." };
}
export async function startCall(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: call, error } = await w.db.rpc("start_practice_call", { p_assistant: str(data, "assistant"), p_direction: str(data, "direction"), p_lead: id(data, "lead") as string });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${call}`);
}
export async function speak(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("speak_as_caller", { p_call: str(data, "call"), p_text: str(data, "text"), p_seen: Number(str(data, "seen")) || 0 })).error); }
export async function hangUp(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("hang_up", { p_call: str(data, "call") })).error); }
export async function deleteCall(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); const { error } = await w.db.rpc("delete_practice_call", { p_call: str(data, "call") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(home(w.tenant.slug)); }
export async function stopAll(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("stop_all_calls", { p_tenant: w.tenant.id, p_stop: str(data, "stop") === "yes" })).error); }
export async function blockNumber(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("block_number", { p_tenant: w.tenant.id, p_phone: str(data, "phone"), p_note: str(data, "note") })).error, "Added."); }
export async function unblockNumber(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("unblock_number", { p_tenant: w.tenant.id, p_block: str(data, "block") })).error); }
