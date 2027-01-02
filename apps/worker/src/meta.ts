/** Talks to Meta about Facebook Pages and Instagram: posts going out, leads coming in. Written from Meta's documentation and not yet run with a real account. */
import { exportFile, type PosterDocument } from "@vorynto/poster";
import sharp, { type Sharp } from "sharp";
import { z } from "zod";

const VERSION = "v27.0";
/** Too quick, so nothing happened and trying again is safe. */
const BUSY = new Set([4, 9, 17, 32, 341, 613, 80001, 80002]);
export type Call = (path: string, o: { token: string; body?: Record<string, string> }) => Promise<{ status: number; json: unknown; error: number | null }>;
/** One request. Throws when nobody can know what happened. */
export const caller = (base = "https://graph.facebook.com"): Call => async (path, { token, body }) => {
  const res = await fetch(`${base.replace(/\/$/, "")}/${VERSION}/${path}`, { method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
  const json: unknown = await res.json().catch(() => null), e = z.object({ error: z.object({ code: z.number() }) }).safeParse(json);
  return { status: res.status, json, error: e.success ? e.data.error.code : res.ok ? null : -1 };
};
class Stop extends Error { outcome: "failed" | "later"; constructor(outcome: Stop["outcome"], why: string) { super(why); this.outcome = outcome; } }
/** What a refusal means when nothing can have gone out by then. */
const refusal = (r: { status: number; error: number | null }) => new Stop(r.status >= 500 || r.status === 429 || BUSY.has(r.error ?? 0) ? "later" : "failed", r.error !== null && r.error >= 0 ? `meta:${r.error}` : `http:${r.status}`);

const pages = z.object({ data: z.array(z.object({ id: z.string(), access_token: z.string().optional() })), paging: z.object({ cursors: z.object({ after: z.string().optional() }).optional(), next: z.string().optional() }).optional() });
/** Our own key opens the list of Pages shared with us, and each Page has a key of its own. Those stay in memory, for ten minutes. */
export function pageKeys(call: Call, token: string) {
  const known = new Map<string, { token: string; until: number }>();
  return async (page: string): Promise<string> => {
    const k = known.get(page); if (k && k.until > Date.now()) return k.token;
    for (let after = "", n = 0; n < 50; n++) {
      const r = await call(`me/accounts?fields=id,access_token&limit=100${after && `&after=${encodeURIComponent(after)}`}`, { token }).catch(() => { throw new Stop("later", "unreachable"); }); if (r.error !== null) throw refusal(r);
      const v = pages.safeParse(r.json); if (!v.success) throw new Stop("later", "unreachable");
      for (const p of v.data.data) if (p.access_token) known.set(p.id, { token: p.access_token, until: Date.now() + 600_000 });
      after = v.data.paging?.next ? (v.data.paging.cursors?.after ?? "") : ""; if (!after || (known.get(page)?.until ?? 0) > Date.now()) break;
    }
    const found = known.get(page); if (!found || found.until <= Date.now()) throw new Stop("failed", "not_shared"); return found.token;
  };
}
type Keys = ReturnType<typeof pageKeys>;

/* ---- posts ---- */
export type PostOut = { id: string; token: string; tenant: string; channel: "facebook" | "instagram"; page: string; account: string; container: string | null; caption: string; photo: string | null; document: PosterDocument | null; assets: { id: string; path: string }[] };
export type PostResult = { outcome: "posted" | "failed" | "unsure" | "later"; url: string | null; error: string | null };
type Tools = { call: Call; keys: Keys; load: (path: string) => Promise<string>; /** Puts the picture where Meta can fetch it, for an hour. */ share: (path: string, file: Buffer) => Promise<string>; unshare: (path: string) => Promise<void>; /** False when the post was taken from us meanwhile. */ note: (container: string) => Promise<boolean>; pause?: number };
/** Instagram takes 4:5 to 1.91:1. A hair outside is trimmed; anything further would cut into the picture, so it is refused. */
export async function fitPicture(file: Buffer, channel: PostOut["channel"]): Promise<Buffer> {
  const img = sharp(file, { limitInputPixels: 300_000_000 }).rotate(), { info } = await img.clone().toBuffer({ resolveWithObject: true }); let w = info.width, h = info.height;
  const jpeg = (s: Sharp) => s.flatten({ background: "#ffffff" }).toColourspace("srgb").jpeg({ quality: 90 }).toBuffer();
  if (channel === "facebook") return jpeg(img.resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }));
  const r = w / h; if (w < 320) throw new Stop("failed", "picture_small"); if (r < 0.8 * 0.98 || r > 1.91 * 1.02) throw new Stop("failed", "picture_shape");
  if (r < 0.8) h = Math.floor(w / 0.8); else if (r > 1.91) w = Math.floor(h * 1.91);
  return jpeg(sharp(await img.extract({ left: Math.floor((info.width - w) / 2), top: Math.floor((info.height - h) / 2), width: w, height: h }).toBuffer()).resize({ width: 1440, withoutEnlargement: true }));
}
const made = z.object({ id: z.string().min(1), post_id: z.string().optional() });
export async function publish(p: PostOut, t: Tools): Promise<PostResult> {
  const path = `${p.tenant}/outgoing/${p.id}.jpg`, done = (outcome: PostResult["outcome"], error: string | null, url: string | null = null): PostResult => ({ outcome, url, error }); let keep = false;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, t.pause ?? ms));
  /** A request that may have published. Silence and server errors are never taken for a no. */
  const risky = async (to: string, token: string, body: Record<string, string>) => { const r = await t.call(to, { token, body }).catch(() => null); if (!r || (r.status >= 500 && !BUSY.has(r.error ?? 0))) return null; if (r.error !== null) throw refusal(r); const v = made.safeParse(r.json); return v.success ? v.data : null; };
  try {
    const token = await t.keys(p.page);
    const picture = async () => {
      if (!p.photo && !p.document) return null; let file: Buffer;
      const bytes = (data: string) => Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
      try { if (p.photo) file = bytes(await t.load(p.photo)); else { const got = new Map(await Promise.all(p.assets.map(async (a) => [a.id, await t.load(a.path)] as const))); file = Buffer.from(await exportFile(p.document!, (id) => got.get(id), "jpeg")); } } catch { throw new Stop("later", "picture"); }
      const ready = await fitPicture(file, p.channel); return t.share(path, ready).catch(() => { throw new Stop("later", "picture"); });
    };
    if (p.channel === "facebook") {
      const url = await picture(), r = url ? await risky(`${p.page}/photos`, token, { url, message: p.caption }) : await risky(`${p.page}/feed`, token, { message: p.caption });
      if (!r) { keep = true; return done("unsure", "unsure"); } return done("posted", null, `https://www.facebook.com/${r.post_id ?? r.id}`);
    }
    // Instagram: prepare it, wait until it is ready, publish it. Each prepared post can be published once, so asking again is safe.
    const status = async (id: string) => { const r = await t.call(`${id}?fields=status_code`, { token }).catch(() => { throw new Stop("later", "unreachable"); }); if (r.error !== null) { if (refusal(r).outcome === "failed") return "GONE"; throw refusal(r); } const v = z.object({ status_code: z.string() }).safeParse(r.json); return v.success ? v.data.status_code : "IN_PROGRESS"; };
    let id = p.container, s = id ? await status(id) : "GONE"; if (s === "PUBLISHED") return done("posted", null);
    if (s === "GONE" || s === "EXPIRED" || s === "ERROR") {
      const url = await picture(); if (!url) throw new Stop("failed", "picture"); const r = await t.call(`${p.account}/media`, { token, body: { image_url: url, caption: p.caption } }).catch(() => { throw new Stop("later", "unreachable"); }); if (r.error !== null) throw refusal(r);
      const v = made.safeParse(r.json); if (!v.success) throw new Stop("later", "unreachable"); id = v.data.id; if (!(await t.note(id))) return done("later", "dropped"); s = await status(id);
    }
    for (let n = 0; n < 5 && s === "IN_PROGRESS"; n++) { await wait(5000); s = await status(id!); }
    if (s === "PUBLISHED") return done("posted", null); if (s === "ERROR" || s === "EXPIRED" || s === "GONE") throw new Stop("failed", "picture"); if (s !== "FINISHED") { keep = true; throw new Stop("later", "not_ready"); }
    const r = await risky(`${p.account}/media_publish`, token, { creation_id: id! }); if (!r) return done("later", "unsure"); // next time we ask whether it went out
    const link = z.object({ permalink: z.url({ protocol: /^https$/ }) }).safeParse((await t.call(`${r.id}?fields=permalink`, { token }).catch(() => null))?.json); return done("posted", null, link.success ? link.data.permalink : null);
  } catch (e) { if (e instanceof Stop) return done(e.outcome, e.message); throw e; } finally { if (!keep) await t.unshare(path).catch(() => {}); }
}

/* ---- leads ---- */
export type LeadWork = { source: string; lead: string; token: string; page: string };
export type LeadRead = { outcome: "read" | "failed" | "later"; lead: Record<string, string>; message: string; error: string | null };
const answers = z.object({ ad_id: z.string().optional(), field_data: z.array(z.object({ name: z.string(), values: z.array(z.union([z.string(), z.number()]).transform(String)) })) });
const OWN = new Set(["full_name", "first_name", "last_name", "email", "work_email", "phone_number", "work_phone_number", "city"]);
/** Turns the answers on a form into a lead. Whatever isn't a contact detail is kept as their message, so nothing they wrote is lost. */
export function toLead(v: z.infer<typeof answers>): { lead: Record<string, string>; message: string } {
  const get = (...names: string[]) => names.map((n) => v.field_data.find((f) => f.name === n)?.values.join(", ").trim()).find(Boolean) ?? "", email = get("email", "work_email"), phone = get("phone_number", "work_phone_number");
  return { lead: { name: (get("full_name") || [get("first_name"), get("last_name")].filter(Boolean).join(" ") || email || phone).slice(0, 120), phone: phone.slice(0, 30), email: email.slice(0, 254), city: get("city").slice(0, 120), interest: "", campaign: v.ad_id ? `Meta ad ${v.ad_id.slice(0, 40)}` : "" },
    message: v.field_data.filter((f) => !OWN.has(f.name) && f.values.length).map((f) => `${f.name.replace(/_/g, " ")}: ${f.values.join(", ")}`).join("\n").slice(0, 2000) };
}
export async function readLead(w: LeadWork, t: { call: Call; keys: Keys }): Promise<LeadRead> {
  const no = (outcome: "failed" | "later", error: string): LeadRead => ({ outcome, lead: {}, message: "", error });
  try {
    const r = await t.call(`${w.lead}?fields=field_data,ad_id`, { token: await t.keys(w.page) }); if (r.error !== null) throw refusal(r);
    const v = answers.safeParse(r.json); return v.success ? { outcome: "read", ...toLead(v.data), error: null } : no("later", "unreadable");
  } catch (e) { return e instanceof Stop ? no(e.outcome, e.message) : no("later", "unreachable"); }
}
