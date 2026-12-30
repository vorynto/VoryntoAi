/** Sends through Meta's WhatsApp Cloud API. Written from Meta's documentation and not yet run with a real account. */
import { z } from "zod";
export type Outgoing = { id: number; body: string; phone: string | null; contact: string | null; from: string };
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
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...(m.phone ? { to: `+${m.phone}` } : { recipient: m.contact }), type: "text", text: { preview_url: false, body: m.body } }),
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) { const r = accepted.safeParse(json); return r.success ? { id: r.data.messages[0]!.id, error: null, retry: false } : unsure; }
    const r = refused.safeParse(json); if (!r.success) return res.status < 500 ? { id: null, error: `http:${res.status}`, retry: res.status === 429 } : unsure;
    if (res.status >= 500 && !BUSY.has(r.data.error.code)) return unsure;
    return { id: null, error: `meta:${r.data.error.code}`, retry: BUSY.has(r.data.error.code) };
  } catch { return unsure; }
}
