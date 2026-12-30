"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { errorMessage } from "@/lib/errors";
import { MODES } from "@/lib/whatsapp";

/* The database checks permission, brand, plan and WhatsApp's own rules for every call here. */
const home = (slug: string) => `/app/${slug}/modules/whatsapp`;
const done = (slug: string, error: { message: string; code?: string } | null, ok?: string): ActionState => { if (error) return { error: errorMessage(error) }; refresh(slug); return ok ? { ok } : undefined; };
export async function startPractice(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const brand = id(data, "brand"); if (!brand) return { error: "Choose a brand." };
  const { error } = await w.db.rpc("start_whatsapp_practice", { p_tenant: w.tenant.id, p_brand: brand }); return done(w.tenant.slug, error);
}
/** Writes as the customer, in a practice chat. A new chat opens straight away. */
export async function writeAsCustomer(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const number = id(data, "number"), chat = id(data, "chat"); if (!number) return { error: "Choose where to practise." };
  const { data: opened, error } = await w.db.rpc("write_as_customer", { p_number: number, p_chat: chat as string, p_name: str(data, "name"), p_text: str(data, "text") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); if (!chat) redirect(`${home(w.tenant.slug)}/${opened}`); return undefined;
}
export async function sendReply(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("send_chat_reply", { p_chat: str(data, "chat"), p_body: str(data, "body"), p_seen: Number(str(data, "seen")) || 0, p_with_ai: str(data, "with_ai") === "yes", p_key: id(data, "key") ?? randomUUID() }); return done(w.tenant.slug, error);
}
export async function addNote(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("add_chat_note", { p_chat: str(data, "chat"), p_body: str(data, "body") })).error, "Note added."); }
export async function setMode(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("set_chat_mode", { p_chat: str(data, "chat"), p_mode: str(data, "mode") })).error, "Saved."); }
export async function assign(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("assign_chat", { p_chat: str(data, "chat"), p_user: id(data, "user") as string })).error, "Saved."); }
export async function saveTags(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("save_chat_tags", { p_chat: str(data, "chat"), p_tags: str(data, "tags").split(",") })).error, "Saved."); }
export async function closeChat(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("close_chat", { p_chat: str(data, "chat"), p_closed: str(data, "closed") === "yes" })).error); }
export async function makeLead(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { data: lead, error } = await w.db.rpc("make_chat_lead", { p_chat: str(data, "chat") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/crm/${lead}`);
}
export async function deleteChat(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const { error } = await w.db.rpc("delete_chat", { p_chat: str(data, "chat") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(home(w.tenant.slug));
}
export async function saveNumber(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const mode = str(data, "mode"); if (!(mode in MODES)) return { error: "Choose who answers." };
  const { error } = await w.db.rpc("save_whatsapp_number", { p_number: str(data, "number"), p_name: str(data, "name"), p_on: str(data, "on") === "on", p_mode: mode, p_intro: str(data, "intro"), p_handover: str(data, "handover"), p_make_leads: str(data, "make_leads") === "on" }); return done(w.tenant.slug, error, "Saved.");
}
export async function saveQuickReply(_: ActionState, data: FormData): Promise<ActionState> {
  const w = await ws(data); const reply = id(data, "reply"); const { error } = await w.db.rpc("save_quick_reply", { p_tenant: w.tenant.id, p_reply: reply as string, p_title: str(data, "title"), p_body: str(data, "body") }); return done(w.tenant.slug, error, reply ? "Saved." : "Added.");
}
export async function deleteQuickReply(_: ActionState, data: FormData): Promise<ActionState> { const w = await ws(data); return done(w.tenant.slug, (await w.db.rpc("delete_quick_reply", { p_tenant: w.tenant.id, p_reply: str(data, "reply") })).error); }
