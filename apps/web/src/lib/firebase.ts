/** Alerts through Google's Firebase, which also passes them to Apple. Written from Google's documentation and not yet run with a real account. */
import { createSign } from "node:crypto";
import { z } from "zod";
const account = z.object({ project_id: z.string().regex(/^[a-z0-9-]{4,}$/), client_email: z.string().min(5), private_key: z.string().includes("PRIVATE KEY"), token_uri: z.url() });
export type Account = z.infer<typeof account>;
/** The key file from Firebase, pasted whole. Null when it isn't one. */
export function readAccount(text: string): Account | null { try { return account.parse(JSON.parse(text)); } catch { return null; } }
export type Alert = { id: number; address: string; title: string; text: string; slug: string; path: string; notice: number | null };
export type Outcome = { outcome: "sent" | "gone" | "later" | "refused"; error: string | null };

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
/** A signed note that we are who the key file says, which Google swaps for a pass that lasts an hour. */
export function assertion(a: Account, now: number): string {
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: a.client_email, scope: SCOPE, aud: a.token_uri, iat: now, exp: now + 3600 })}`;
  return `${body}.${createSign("RSA-SHA256").update(body).sign(a.private_key, "base64url")}`;
}
/** Only what the phone has to show. No phone numbers, notes or messages, because Google and Apple carry it and a locked screen shows it. */
export const message = (m: Alert) => ({ message: {
  fid: m.address, notification: { title: m.title, body: m.text }, data: { slug: m.slug, path: m.path, notice: m.notice === null ? "" : String(m.notice) },
  // The tag and the collapse id make a repeat replace the first one instead of buzzing as a second.
  android: { priority: "high", ttl: "43200s", notification: { channel_id: "alerts", tag: `a${m.id}` } },
  apns: { headers: { "apns-collapse-id": `a${m.id}`, "apns-expiration": String(Math.floor(Date.now() / 1000) + 43200) }, payload: { aps: { sound: "default" } } },
} });
const refused = z.object({ error: z.object({ status: z.string().optional(), details: z.array(z.object({ errorCode: z.string().optional() })).optional() }) });

export function firebase(a: Account, base = "https://fcm.googleapis.com") {
  let pass: { token: string; until: number } | null = null;
  const enter = async () => {
    if (pass && pass.until > Date.now()) return pass.token;
    const r = await fetch(a.token_uri, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: assertion(a, Math.floor(Date.now() / 1000)) }) });
    const got = z.object({ access_token: z.string().min(1), expires_in: z.number() }).safeParse(await r.json().catch(() => null)); if (!r.ok || !got.success) throw new Error(`no_pass:${r.status}`);
    pass = { token: got.data.access_token, until: Date.now() + (got.data.expires_in - 120) * 1000 }; return pass.token;
  };
  return async (m: Alert): Promise<Outcome> => {
    try {
      const r = await fetch(`${base.replace(/\/$/, "")}/v1/projects/${a.project_id}/messages:send`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${await enter()}`, "content-type": "application/json" }, body: JSON.stringify(message(m)) });
      if (r.ok) return { outcome: "sent", error: null };
      const why = refused.safeParse(await r.json().catch(() => null)), code = (why.success && (why.data.error.details?.find((d) => d.errorCode)?.errorCode ?? why.data.error.status)) || `http:${r.status}`;
      if (code === "UNREGISTERED" || code === "SENDER_ID_MISMATCH") return { outcome: "gone", error: code };
      if (r.status === 401) pass = null;
      return { outcome: r.status === 401 || r.status === 429 || r.status >= 500 ? "later" : "refused", error: code };
    } catch (e) { const s = e instanceof Error ? e.message : ""; return { outcome: "later", error: s.startsWith("no_pass") ? s : "unreachable" }; }
  };
}
