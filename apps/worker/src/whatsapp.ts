/** Sends through Meta's WhatsApp Cloud API. Written from Meta's documentation and not yet run with a real account. */
import { z } from "zod";
export type Outgoing = { id: number; body: string; phone: string | null; contact: string | null; from: string; template?: { name: string; language: string; values: string[] } | null };
export type Sent = { id: string | null; error: string | null; retry: boolean };
const VERSION = "v27.0";
/** Meta refused these because we were too quick, so nothing went out and trying again is safe. */
const BUSY = new Set([4, 80007, 130429, 131056]);
const accepted = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) }), refused = z.object({ error: z.object({ code: z.number() }) });
/** After a timeout or a server error nobody knows whether the message went out, so it's reported as `unsure` and never sent again. */
export async function sendWhatsApp(m: Outgoing, o: { token: string; base?: string }): Promise<Sent> {
  const unsure = { id: null, error: "unsure", retry: false };
  try {
    const res = await fetch(`${(o.base ?? "https://graph.facebook.com").replace(/\/$/, "")}/${VERSION}/${m.from}/messages`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/json", authorization: `Bearer ${o.token}` },
      // Customers can hide their number. Then Meta's own id for them is the address.
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...(m.phone ? { to: `+${m.phone}` } : { recipient: m.contact }), ...(m.template ? { type: "template", template: { name: m.template.name, language: { code: m.template.language }, ...(m.template.values.length ? { components: [{ type: "body", parameters: m.template.values.map((text) => ({ type: "text", text })) }] } : {}) } } : { type: "text", text: { preview_url: false, body: m.body } }) }),
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) { const r = accepted.safeParse(json); return r.success ? { id: r.data.messages[0]!.id, error: null, retry: false } : unsure; }
    const r = refused.safeParse(json); if (!r.success) return res.status < 500 ? { id: null, error: `http:${res.status}`, retry: res.status === 429 } : unsure;
    if (res.status >= 500 && !BUSY.has(r.data.error.code)) return unsure;
    return { id: null, error: `meta:${r.data.error.code}`, retry: BUSY.has(r.data.error.code) };
  } catch { return unsure; }
}

export type TemplateWork = { id: string; waba: string; do: "create" | "look"; provider_id: string | null; name: string; category: "utility" | "marketing"; language: string; body: string; samples: string[]; footer: string };
export type TemplateNews = { outcome: "known" | "refused" | "later"; provider_id: string | null; status: string | null; category: string | null; reason: string | null };
const known = z.object({ id: z.string().min(1), status: z.string(), category: z.string().optional() }), listed = z.object({ data: z.array(known.extend({ name: z.string() })), paging: z.object({ cursors: z.object({ after: z.string().optional() }).optional(), next: z.string().optional() }).optional() });
const failed = z.object({ error: z.object({ code: z.number(), error_subcode: z.number().optional() }) });
/** Passes a template on for approval, or asks Meta what became of it. Safe to repeat: our names are unique, and Meta refuses a name it already has. */
export async function workTemplate(t: TemplateWork, o: { token: string; base?: string }): Promise<TemplateNews> {
  const base = `${(o.base ?? "https://graph.facebook.com").replace(/\/$/, "")}/${VERSION}`; const later = (reason: string): TemplateNews => ({ outcome: "later", provider_id: null, status: null, category: null, reason });
  const call = async (path: string, body?: object) => { const res = await fetch(`${base}/${path}`, { method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { authorization: `Bearer ${o.token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) }); return { ok: res.ok, status: res.status, json: (await res.json().catch(() => null)) as unknown }; };
  const found = (r: z.infer<typeof known>): TemplateNews => ({ outcome: "known", provider_id: r.id, status: r.status, category: r.category ?? null, reason: null });
  const byName = async () => {
    for (let after = "", page = 0; page < 70; page++) {
      const r = await call(`${t.waba}/message_templates?fields=id,name,status,category&limit=100${after && `&after=${encodeURIComponent(after)}`}`), v = r.ok ? listed.safeParse(r.json) : null; if (!v?.success) return later(`http:${r.status}`);
      const hit = v.data.data.find((x) => x.name === t.name); if (hit) return found(hit); after = v.data.paging?.next ? (v.data.paging.cursors?.after ?? "") : ""; if (!after) break;
    }
    return later("not_found");
  };
  try {
    if (t.do === "look") { if (!t.provider_id) return await byName(); const r = await call(`${t.provider_id}?fields=id,status,category`), v = r.ok ? known.safeParse(r.json) : null; return v?.success ? found(v.data) : later(`http:${r.status}`); }
    const r = await call(`${t.waba}/message_templates`, { name: t.name, language: t.language, category: t.category.toUpperCase(), components: [
      { type: "BODY", text: t.body, ...(t.samples.length ? { example: { body_text: [t.samples] } } : {}) }, ...(t.footer ? [{ type: "FOOTER", text: t.footer }] : []),
      ...(t.category === "marketing" ? [{ type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "STOP" }] }] : []) ] }); // tapping it sends us the word STOP, which ends everything
    if (r.ok) { const v = known.safeParse(r.json); return v.success ? found(v.data) : later("unsure"); }
    const e = failed.safeParse(r.json); if (!e.success) return later(`http:${r.status}`); if (e.data.error.error_subcode === 2388024) return await byName(); // an earlier try did arrive
    if (r.status >= 500 || r.status === 429 || BUSY.has(e.data.error.code)) return later(`meta:${e.data.error.code}`); return { ...later(`meta:${e.data.error.error_subcode ?? e.data.error.code}`), outcome: "refused" };
  } catch { return later("unsure"); }
}
