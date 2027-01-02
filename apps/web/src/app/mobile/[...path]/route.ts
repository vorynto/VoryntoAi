import { after } from "next/server";
import { sendNotices } from "@/lib/send-notices";
import { env } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { allowed, bearer, OLDEST_APP, personOf } from "@/lib/phone";
import { withinRate } from "@/lib/request";

const say = (status: number, code: string, message: string) => Response.json({ code, error_code: code, message, msg: message, hint: message, details: null }, { status, headers: { "cache-control": "no-store" } });
const slow = () => say(429, "too_many", "Too many attempts. Wait a few minutes and try again.");
/** The phone app's way in. See lib/phone.ts for what passes, and D145 for why it isn't Supabase's own address. */
async function pass(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/"), kind = allowed(req.method, path), url = new URL(req.url); if (!kind) return say(404, "not_found", "Not found");
  const build = Number(req.headers.get("x-app-build")); if (!(build >= OLDEST_APP)) return say(426, "old_app", "This version of the app no longer works. Please update it.");
  const body = req.method === "POST" ? await req.text() : undefined; if ((body?.length ?? 0) > 200_000) return say(413, "too_large", "That’s too much to send at once.");
  const token = bearer(req.headers.get("authorization"));
  if (kind === "token") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      let email = ""; try { email = String((JSON.parse(body!) as { email?: unknown }).email ?? "").trim().toLowerCase().slice(0, 254); } catch { /* refused below */ } if (!email) return say(400, "invalid", "Enter your email address.");
      if (!(await withinRate("login", 10, 600, email)) || !(await withinRate("login-ip", 60, 600))) return slow();
    } else if (grant !== "refresh_token") return say(404, "not_found", "Not found");
  } else if (!token || !personOf(token)) return say(401, "signed_out", "Sign in again.");
  if (kind === "code" && !(await withinRate("second-step", 10, 600, personOf(token!)!))) return slow();
  const e = env(), headers = new Headers({ apikey: e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }); if (token) headers.set("authorization", `Bearer ${token}`);
  for (const h of ["content-type", "accept", "accept-profile", "content-profile", "prefer", "range", "range-unit", "x-supabase-api-version"]) { const v = req.headers.get(h); if (v) headers.set(h, v); }
  let r: Response; try { r = await fetch(`${new URL(e.NEXT_PUBLIC_SUPABASE_URL).origin}/${path}${url.search}`, { method: req.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(25_000) }); } catch { return say(503, "unreachable", "We couldn’t reach our servers. Try again in a moment."); }
  const back = new Headers({ "cache-control": "no-store" }); for (const h of ["content-type", "content-range", "x-supabase-api-version"]) { const v = r.headers.get(h); if (v) back.set(h, v); }
  if (r.ok) { if (kind === "action") after(() => sendNotices()); return new Response(req.method === "HEAD" || r.status === 204 ? null : r.body, { status: r.status, headers: back }); }
  const wrong = (await r.json().catch(() => null)) as { code?: string; error_code?: string; message?: string } | null;
  // The same words as the website, so the app needs no list of its own.
  if (kind === "token" || kind === "code" || kind === "session") return r.status === 429 ? slow() : say(r.status, wrong?.error_code ?? "failed",
    kind === "code" ? "That code isn’t right. Wait for a new one in your app and try again." : wrong?.error_code === "email_not_confirmed" ? "Confirm your email first. Check your inbox for the link." : url.searchParams.get("grant_type") === "password" ? "That email and password don’t match." : "Sign in again.");
  if (r.status === 401) return Response.json(wrong ?? {}, { status: 401, headers: back });
  return Response.json({ ...wrong, hint: errorMessage(wrong) }, { status: r.status, headers: back });
}
export { pass as GET, pass as HEAD, pass as POST };
