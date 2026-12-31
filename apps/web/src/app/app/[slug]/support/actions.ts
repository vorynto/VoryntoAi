"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { UploadError } from "@/lib/studio";
import { attach, readFile } from "@/lib/support-files";
/* The database checks who may see and answer each ticket. None of this needs an active subscription. */
export async function openTicket(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); let file; try { file = await readFile(d); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  const { data, error } = await w.db.rpc("open_ticket", { p_tenant: w.tenant.id, p_subject: str(d, "subject"), p_category: str(d, "category"), p_priority: str(d, "priority") || "normal", p_body: str(d, "body") }); if (error) return { error: errorMessage(error) };
  const t = data as { id: string; message: string }; const question = id(d, "question");
  if (question) { const { error: e } = await w.db.rpc("link_help_ticket", { p_question: question, p_ticket: t.id }); if (e) console.error(e.message); }
  const lost = await attach(w.db, t.message, w.tenant.id, file); after(() => dispatchEmails()); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/support/${t.id}${lost ? "?file=lost" : ""}`);
}
export async function askHelp(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("ask_help", { p_tenant: w.tenant.id, p_question: str(d, "question"), p_follows: id(d, "follows") as string }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/support/ask/${data}`);
}
export async function rateHelp(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("rate_help", { p_question: str(d, "question"), p_helpful: str(d, "helpful") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function reply(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); let file; try { file = await readFile(d); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  const { data, error } = await w.db.rpc("reply_to_ticket", { p_ticket: str(d, "ticket"), p_body: str(d, "body") }); if (error) return { error: errorMessage(error) };
  const lost = await attach(w.db, data, w.tenant.id, file); after(() => dispatchEmails()); refresh(w.tenant.slug); return { ok: lost ? `Your message was sent, but without the file. ${lost}` : "Sent." };
}
export async function solve(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("solve_ticket", { p_ticket: str(d, "ticket") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function rate(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("rate_ticket", { p_ticket: str(d, "ticket"), p_rating: str(d, "rating"), p_note: str(d, "note") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Thank you. That helps us do better." };
}
