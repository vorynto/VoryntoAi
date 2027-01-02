"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { emailBriefSchema, emailByRules, emailContentSchema } from "@vorynto/poster/email";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { fromIndia } from "@/lib/calendar";
import type { Json } from "@/lib/database.types";
import { readPeople } from "@/lib/email-campaigns";
import { errorMessage } from "@/lib/errors";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";

/* The database checks permission, brand access, consent, limits and approval for every call here. */
const home = (slug: string) => `/app/${slug}/modules/email`;
const none = null as unknown as string;
export async function createEmail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const brand = id(d, "brand"); if (!brand) return { error: "Choose a brand." };
  const b = emailBriefSchema.safeParse({ about: str(d, "about"), offer: str(d, "offer"), button: str(d, "button"), link: str(d, "link"), language: str(d, "language"), design: str(d, "design") || undefined }); if (!b.success) return { error: b.error.issues[0]!.message };
  const own = emailByRules(b.data);
  const { data, error } = await w.db.rpc("save_email", { p_tenant: w.tenant.id, p_email: none, p_expected: none, p_brand: brand, p_name: str(d, "name") || own.subject, p_subject: own.subject, p_preview: own.preview, p_content: own.content, p_audience: "", p_brief: b.data, p_write: str(d, "ai") === "yes", p_idempotency_key: id(d, "key") ?? randomUUID() });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${(data as { id: string }).id}`);
}
export type EmailInput = { name: string; subject: string; preview: string; audience: string; content: unknown };
export async function saveEmail(slug: string, email: string, revision: string, v: EmailInput): Promise<{ error: string } | { revision: string }> {
  if (!UUID.test(email) || !UUID.test(revision)) return { error: errorMessage({ message: "NOT_FOUND" }) }; const w = await getWorkspace(slug); const content = emailContentSchema.safeParse(v.content); if (!content.success) return { error: errorMessage({ message: "INVALID_CAMPAIGN" }) };
  const { data: e } = await w.db.from("emails").select("brand_id, brief").eq("id", email).eq("tenant_id", w.tenant.id).maybeSingle(); if (!e) return { error: errorMessage({ message: "NOT_FOUND" }) };
  const { data, error } = await w.db.rpc("save_email", { p_tenant: w.tenant.id, p_email: email, p_expected: revision, p_brand: e.brand_id, p_name: String(v.name), p_subject: String(v.subject), p_preview: String(v.preview), p_content: content.data as unknown as Json, p_audience: String(v.audience), p_brief: e.brief, p_write: false, p_idempotency_key: none });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { revision: (data as { revision: string }).revision };
}
export async function copyEmail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data: e } = await w.db.from("emails").select("brand_id, name, subject, preview, content, audience, brief, follow_up").eq("id", str(d, "email")).eq("tenant_id", w.tenant.id).maybeSingle(); if (!e) return { error: errorMessage({ message: "NOT_FOUND" }) };
  const { data, error } = await w.db.rpc("save_email", { p_tenant: w.tenant.id, p_email: none, p_expected: none, p_brand: e.brand_id, p_name: `${e.name.slice(0, 113)} (copy)`, p_subject: e.subject, p_preview: e.preview, p_content: e.content, p_audience: e.audience, p_brief: e.brief, p_write: false, p_idempotency_key: id(d, "key") ?? randomUUID() });
  if (error) return { error: errorMessage(error) }; const made = data as { id: string; revision: string };
  if (e.follow_up) { const r = await w.db.rpc("set_email_use", { p_email: made.id, p_expected: made.revision, p_follow_up: true }); if (r.error) return { error: errorMessage(r.error) }; }
  refresh(w.tenant.slug); redirect(`${home(w.tenant.slug)}/${made.id}`);
}
/** Whether it goes to a group at a set time, or to one lead at a time from an automation. */
export async function emailUse(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_email_use", { p_email: str(d, "email"), p_expected: str(d, "revision"), p_follow_up: str(d, "use") === "follow_up" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function askApproval(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("request_email_approval", { p_email: str(d, "email"), p_expected: str(d, "revision"), p_note: str(d, "note") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Sent for approval." };
}
export async function testEmail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("send_test_email", { p_email: str(d, "email"), p_expected: str(d, "revision") }); return error ? { error: errorMessage(error) } : { ok: `On its way to ${w.user.email}.` };
}
export async function scheduleEmail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const later = str(d, "when") === "later"; const at = later ? fromIndia(str(d, "at")) : null; if (later && !at) return { error: "Enter a full date and time." };
  const { error } = await w.db.rpc("schedule_email", { p_email: str(d, "email"), p_expected: str(d, "revision"), p_at: at ?? none }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: later ? "Scheduled." : "Sending starts within a few seconds." };
}
export async function controlEmail(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const action = str(d, "action"); const { error } = await w.db.rpc("control_email", { p_email: str(d, "email"), p_action: action }); if (error) return { error: errorMessage(error) };
  refresh(w.tenant.slug); if (action === "delete") redirect(home(w.tenant.slug)); return undefined;
}
export async function saveSender(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("save_email_sender", { p_tenant: w.tenant.id, p_brand: str(d, "brand"), p_from_name: str(d, "from_name"), p_reply_to: str(d, "reply_to"), p_address: str(d, "address") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export type Added = { added: number; existing: number; stopped: number; skipped: number[] };
type People = { brand: string; group: string; note: string; agreed: boolean; rows: { email: string; name: string }[] };
export async function importPeople(slug: string, v: People, source: "typed" | "import" = "import"): Promise<{ error: string } | Added> {
  if (!UUID.test(v.brand)) return { error: "Choose a brand." }; const w = await getWorkspace(slug);
  const { data, error } = await w.db.rpc("add_email_contacts", { p_tenant: w.tenant.id, p_brand: v.brand, p_rows: v.rows, p_group: String(v.group), p_source: source, p_note: String(v.note), p_agreed: v.agreed === true }); if (error) return { error: errorMessage(error) }; refresh(slug); return data as Added;
}
export async function addPeople(_: ActionState, d: FormData): Promise<ActionState> {
  const rows = readPeople(str(d, "people")); if (!rows.length) return { error: "Enter at least one email address." };
  const r = await importPeople(str(d, "slug"), { brand: str(d, "brand"), group: str(d, "group"), note: str(d, "note"), agreed: d.get("agreed") === "on", rows }, "typed"); if ("error" in r) return r;
  const said = [`${r.added} added.`, r.existing && `${r.existing} already there.`, r.stopped && `${r.stopped} asked to stop, so they weren’t added.`, r.skipped.length && `Not an email address: line ${r.skipped.slice(0, 20).join(", ")}.`].filter(Boolean).join(" "); return r.added || r.existing ? { ok: said } : { error: said };
}
export async function addLeads(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("add_leads_to_emails", { p_tenant: w.tenant.id, p_brand: str(d, "brand"), p_group: str(d, "group") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: data ? `${data} ${data === 1 ? "lead" : "leads"} added.` : "No new leads to add. Only leads who agreed and have an email address are added." };
}
export async function changePerson(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("change_email_contact", { p_contact: str(d, "contact"), p_action: str(d, "action"), p_group: str(d, "group") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
