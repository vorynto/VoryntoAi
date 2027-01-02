/* Turns what other systems send into one lead. The database cleans every field and decides whether to keep it. */
export type Inbound = { external: string; lead: Record<string, string>; from: string; message: string; consent: string; test: boolean };
export const inboundPath = (kind: string, id: string) => `/api/leads/${kind === "google_ads" ? "google" : "in"}/${id}`;
type Any = Record<string, unknown>;
const obj = (v: unknown): Any | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Any) : null);
const text = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");

const KNOWN = new Set(["FULL_NAME", "FIRST_NAME", "LAST_NAME", "EMAIL", "WORK_EMAIL", "PHONE_NUMBER", "WORK_PHONE", "PHONE_NUMBER_VERIFIED", "CITY"]);
/** A lead from a Google lead form. Fields are in https://developers.google.com/google-ads/webhook/docs/implementation. */
export function fromGoogle(body: unknown): (Inbound & { key: string }) | null {
  const b = obj(body); if (!b || !Array.isArray(b.user_column_data)) return null;
  const answers = b.user_column_data.map(obj).filter((x) => x !== null).map((x) => ({ id: text(x.column_id, 80), name: text(x.column_name, 120), value: text(x.string_value, 500) })).filter((x) => x.value);
  const get = (...ids: string[]) => ids.map((i) => answers.find((a) => a.id === i)?.value).find(Boolean) ?? "";
  const email = get("EMAIL", "WORK_EMAIL"), phone = get("PHONE_NUMBER", "WORK_PHONE");
  return {
    key: text(b.google_key, 200), external: text(b.lead_id, 200), from: "google_ads", test: b.is_test === true,
    lead: { name: (get("FULL_NAME") || [get("FIRST_NAME"), get("LAST_NAME")].filter(Boolean).join(" ") || email || phone).slice(0, 120), phone: phone.slice(0, 30), email: email.slice(0, 254), city: get("CITY").slice(0, 120), interest: get("PRODUCT", "SERVICE", "OFFER", "PROPERTY_TYPE", "CATEGORY").slice(0, 200), campaign: b.campaign_id ? `Google campaign ${text(b.campaign_id, 40)}` : "" },
    // Everything else the person answered, so nothing they wrote is lost.
    message: answers.filter((a) => !KNOWN.has(a.id)).map((a) => `${a.name || a.id.toLowerCase().replace(/_/g, " ")}: ${a.value}`).join("\n").slice(0, 2000),
    consent: "Sent their details through a Google lead form",
  };
}
/** A lead from a website or another system, in the shape the Connections page shows. */
export function fromSystem(body: unknown): Inbound | null {
  const b = obj(body); if (!b) return null; const f = (k: string, max: number) => text(b[k], max);
  return { external: f("id", 200), from: f("source", 20), test: b.test === true, message: f("message", 2000), consent: f("consent", 500), lead: { name: f("name", 120), phone: f("phone", 30), email: f("email", 254), city: f("city", 120), interest: f("interest", 200), campaign: f("campaign", 120) } };
}
/** Which leads Meta says are new. It sends only their ids. */
export function newLeads(body: unknown): { page: string; lead: string }[] {
  const b = obj(body), list = (v: unknown) => (Array.isArray(v) ? v.map(obj).filter((x) => x !== null) : []); if (b?.object !== "page") return [];
  return list(b.entry).flatMap((e) => list(e.changes).filter((c) => c.field === "leadgen").map((c) => obj(c.value)).filter((v) => v !== null).map((v) => ({ page: text(v.page_id, 30) || text(e.id, 30), lead: text(v.leadgen_id, 40) }))).filter((l) => /^\d+$/.test(l.page) && /^\d+$/.test(l.lead));
}
/** What the sender is told. Only "limit" asks them to try again later. */
export const ANSWERS: Record<string, [status: number, message: string]> = {
  ok: [200, ""], same: [200, ""], test: [200, ""], unknown: [401, "The address or key is wrong."], closed: [403, "This connection is closed."],
  invalid: [422, "A name is needed, and a working phone number or email address."], limit: [503, "No new leads can be added this month."],
};
