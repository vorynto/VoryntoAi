"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, refresh, str, ws } from "@/lib/action";
import { fromIndia } from "@/lib/calendar";
import { sendNotices } from "@/lib/send-notices";
import { errorMessage } from "@/lib/errors";
import { toPaise } from "@/lib/leads";
import { getWorkspace } from "@/lib/session";
import { getPeople } from "./data";

/* The database checks permission, who the lead belongs to, duplicates and the allowance for every call here. */
const fields = (d: FormData) => { const value = toPaise(str(d, "value")); return value === undefined ? null : { ...Object.fromEntries(["name", "phone", "email", "city", "interest", "campaign", "ad_set", "ad"].map((k) => [k, str(d, k)])), value_minor: value }; };
const badValue = { error: errorMessage({ message: "INVALID_LEAD_VALUE" }) };

export async function createLead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const brand = id(d, "brand"); if (!brand) return { error: "Choose a brand." }; const lead = fields(d); if (!lead) return badValue;
  const { data, error } = await w.db.rpc("create_lead", { p_tenant: w.tenant.id, p_brand: brand, p_lead: lead, p_source: str(d, "source"), p_consent: str(d, "consent"), p_note: str(d, "note").slice(0, 2000), p_assign_to: id(d, "assigned_to") as string });
  if (error) return { error: errorMessage(error) };
  const r = data as { id: string; existing: boolean }; after(() => sendNotices()); refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/crm/${r.id}${r.existing ? "?existing=1" : ""}`);
}
export async function updateLead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const lead = fields(d); if (!lead) return badValue;
  const { error } = await w.db.rpc("update_lead", { p_lead: str(d, "lead"), p_version: Number(str(d, "version")), p_fields: lead, p_source: str(d, "source"), p_consent: str(d, "consent") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
export async function moveLead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("move_lead", { p_lead: str(d, "lead"), p_stage: str(d, "stage"), p_reason: str(d, "reason") });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Moved." };
}
export async function assignLead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("assign_lead", { p_lead: str(d, "lead"), p_user: id(d, "assigned_to") as string });
  if (error) return { error: errorMessage(error) }; after(() => sendNotices()); refresh(w.tenant.slug); return { ok: "Owner changed." };
}
export async function logActivity(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("log_lead_activity", { p_lead: str(d, "lead"), p_kind: str(d, "kind"), p_body: str(d, "body").slice(0, 2000), p_done: d.get("done") === "on" });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Added." };
}
export async function planFollowUp(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const clear = Boolean(d.get("clear")); const at = clear ? null : fromIndia(str(d, "at")); if (!clear && !at) return { error: "Choose a date and time." };
  const { error } = await w.db.rpc("set_lead_follow_up", { p_lead: str(d, "lead"), p_at: at as string, p_note: str(d, "note") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: clear ? "Follow-up removed." : "Follow-up planned." };
}
export async function deleteLead(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_lead", { p_lead: str(d, "lead") });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); redirect(`/app/${w.tenant.slug}/modules/crm`);
}
export type ImportResult = { error: string } | { added: number; existing: number; skipped: { row: number; reason: string }[] };
export async function importLeads(slug: string, v: { brand: string; source: string; consent: string; share: boolean; rows: Record<string, string>[] }): Promise<ImportResult> {
  const w = await getWorkspace(slug); const bad: { row: number; reason: string }[] = []; const rows: Record<string, string | null>[] = []; const line: number[] = [];
  if (!Array.isArray(v.rows) || v.rows.length > 1000) return { error: errorMessage({ message: "IMPORT_SIZE" }) };
  v.rows.forEach(({ value, ...r }, i) => { const paise = toPaise(value ?? ""); if (paise === undefined) bad.push({ row: i + 1, reason: badValue.error }); else { rows.push({ ...r, value_minor: paise }); line.push(i + 1); } });
  if (!rows.length) return { added: 0, existing: 0, skipped: bad };
  const { data, error } = await w.db.rpc("import_leads", { p_tenant: w.tenant.id, p_brand: v.brand, p_rows: rows, p_source: v.source, p_consent: v.consent, p_share_out: v.share });
  if (error) return { error: errorMessage(error) };
  const r = data as { added: number; existing: number; skipped: { row: number; reason: string }[] };
  refresh(slug); return { ...r, skipped: [...bad, ...r.skipped.map((s) => ({ row: line[s.row - 1]!, reason: errorMessage({ message: s.reason }) }))].sort((a, b) => a.row - b.row) };
}
export async function saveStages(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const ids = d.getAll("stage_id").map(String); const stages = d.getAll("stage_name").map((n, i) => ({ id: ids[i] || null, name: String(n).trim() }));
  const { error } = await w.db.rpc("save_lead_stages", { p_tenant: w.tenant.id, p_stages: stages });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Pipeline saved." };
}
export async function saveRotation(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("set_lead_rotation", { p_tenant: w.tenant.id, p_users: d.getAll("people").map(String) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: "Saved." };
}
/* Who gets which new leads. */
const lines = (d: FormData, k: string) => str(d, k).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
export async function saveRule(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d), rule = id(d, "rule"); const { error } = await w.db.rpc("save_lead_rule", { p_tenant: w.tenant.id, p_rule: rule as string, p_data: { name: str(d, "name"), brand: id(d, "brand"), sources: d.getAll("sources").map(String), cities: lines(d, "cities"), interests: lines(d, "interests"), campaigns: lines(d, "campaigns"), on: !rule || d.get("on") === "on" }, p_people: d.getAll("people").map(String) });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: rule ? "Saved." : "Rule added. It’s last in the list." };
}
export async function moveRule(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("move_lead_rule", { p_rule: str(d, "rule"), p_up: str(d, "up") === "yes" }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function deleteRule(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_lead_rule", { p_rule: str(d, "rule") }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
export async function tryRules(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const [{ data, error }, people] = await Promise.all([w.db.rpc("test_lead_rules", { p_tenant: w.tenant.id, p_brand: id(d, "brand") as string, p_source: str(d, "source"), p_lead: { city: str(d, "city"), interest: str(d, "interest"), campaign: str(d, "campaign") } }), getPeople(w)]); if (error) return { error: errorMessage(error) };
  const r = data as { rule: string | null; to: string | null }; return { ok: !r.to ? "No rule fits, and nobody is taking turns. This lead would have no owner." : r.rule ? `The rule “${r.rule}” fits. ${people.name(r.to)} would get it.` : `No rule fits. ${people.name(r.to)} would get it, as the next one taking turns.` };
}
export async function saveForm(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const form = id(d, "form"); const brand = id(d, "brand"); if (!form && !brand) return { error: "Choose a brand." }; if (!str(d, "title")) return { error: "Give the form a heading." };
  const { error } = await w.db.rpc("save_lead_form", { p_tenant: w.tenant.id, p_form: form as string, p_brand: brand as string, p_title: str(d, "title"), p_intro: str(d, "intro"), p_options: str(d, "options").split(/\r?\n/), p_thanks: str(d, "thanks"), p_assign_to: id(d, "assigned_to") as string, p_open: !form || d.get("open") === "on" });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: form ? "Saved." : "Form created. Its link is in the list." };
}
/* Connections that bring leads in. A key is shown once, straight after it is made. */
export async function saveSource(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const source = id(d, "source"); const { data, error } = await w.db.rpc("save_lead_source", { p_tenant: w.tenant.id, p_source: source as string, p_brand: id(d, "brand") as string, p_kind: str(d, "kind"), p_name: str(d, "name"), p_assign_to: id(d, "assigned_to") as string, p_open: d.get("open") === "on" });
  if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); const key = (data as { key: string | null }).key; return { ok: source ? "Saved." : !key ? "Added. New leads arrive by themselves." : `Added. Copy the key now, it isn’t shown again: ${key}` };
}
export async function newSourceKey(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { data, error } = await w.db.rpc("new_lead_source_key", { p_source: id(d, "source") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return { ok: `New key, shown only now: ${data}` };
}
export async function deleteSource(_: ActionState, d: FormData): Promise<ActionState> {
  const w = await ws(d); const { error } = await w.db.rpc("delete_lead_source", { p_source: id(d, "source") as string }); if (error) return { error: errorMessage(error) }; refresh(w.tenant.slug); return undefined;
}
