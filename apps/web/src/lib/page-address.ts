import "server-only";
import { Resolver } from "node:dns/promises";
import { env } from "./env";
/* A company's own web address for its landing pages. DNS proves the name is theirs, then our hosting has to accept it. */
export const RECORD = "_vorynto";
export const target = () => env().PAGES_TARGET ?? "cname.vercel-dns.com";
export const proof = (token: string) => `vorynto-verify=${token}`;
type Lookup = (name: string) => Promise<string[][]>;
const lookup: Lookup = (name) => new Resolver({ timeout: 3000, tries: 2 }).resolveTxt(name);
/** Null when DNS couldn't be asked at all, which says nothing about the record. */
export async function hasProof(host: string, token: string, ask: Lookup = lookup): Promise<boolean | null> {
  try { return (await ask(`${RECORD}.${host}`)).some((parts) => parts.join("").trim() === proof(token)); }
  catch (e) { return ["ENOTFOUND", "ENODATA"].includes((e as { code?: string }).code ?? "") ? false : null; }
}
/* Adding names to our hosting by itself is optional. Without the three values, staff do it by hand from Super Admin. */
const call = async (path: string, init: RequestInit, send: typeof fetch) => {
  const { HOSTING_TOKEN: token, HOSTING_PROJECT: project, HOSTING_TEAM: team } = env(); if (!token || !project || !team) return null;
  return send(`https://api.vercel.com${path.replace("{project}", encodeURIComponent(project))}?teamId=${encodeURIComponent(team)}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10_000), redirect: "error" });
};
/** True only when the hosting has the name and will answer on it. Anything else is left to our staff. */
export async function host(name: string, send: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await call("/v10/projects/{project}/domains", { method: "POST", body: JSON.stringify({ name }) }, send); if (!r) return false;
    if (r.ok) return ((await r.json()) as { verified?: boolean }).verified === true;
    console.error("Hosting refused a page address", r.status); return false;
  } catch (e) { console.error("Hosting could not be reached", (e as Error).name); return false; }
}
export async function unhost(name: string, send: typeof fetch = fetch): Promise<boolean> {
  try { const r = await call(`/v9/projects/{project}/domains/${encodeURIComponent(name)}`, { method: "DELETE" }, send); return Boolean(r && (r.ok || r.status === 404)); } catch { return false; }
}
/** What someone typed, as a plain host name: no https, no path, other alphabets turned into their DNS form. */
export function toHost(typed: string) { try { return new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `https://${typed}`).hostname.replace(/\.$/, ""); } catch { return ""; } }
