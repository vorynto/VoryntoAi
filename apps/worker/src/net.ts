/**
 * Opens web addresses that customers typed. Anyone could type the address of a machine inside our own network, so every
 * connection is checked at the moment it is made, after the name was looked up, and redirects are never followed here.
 */
import { lookup } from "node:dns";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { createGunzip } from "node:zlib";

export type Reply = { url: string; status: number; type: string; location: string | null; robots: string; body: string; ms: number };
export type Fetcher = (url: string) => Promise<Reply>;
export class NetError extends Error { kind: "not_found" | "private" | "unreachable"; constructor(kind: NetError["kind"], detail = "") { super(detail || kind); this.kind = kind; } }

const v4 = (ip: string) => ip.split(".").reduce((n, p) => n * 256 + Number(p), 0);
const CLOSED = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3"]
  .map((r) => { const [ip, bits] = r.split("/"); const size = 2 ** (32 - Number(bits)); return [v4(ip!), v4(ip!) + size] as const; });
/** Only addresses on the open internet. For IPv6 that is 2000::/3, less the ranges that wrap an IPv4 address or are kept for examples. */
export function isPublic(ip: string): boolean {
  if (isIP(ip) === 4) { const n = v4(ip); return !CLOSED.some(([a, b]) => n >= a && n < b); }
  if (isIP(ip) !== 6) return false;
  const [first = "", second = ""] = ip.toLowerCase().split(":"); const a = parseInt(first || "0", 16), b = parseInt(second || "0", 16);
  return a >= 0x2000 && a <= 0x3fff && a !== 0x2002 && !(a === 0x2001 && (b < 0x200 || b === 0xdb8)) && !(a === 0x3fff && b < 0x1000);
}

/** Looks a name up and refuses it if any of its addresses is closed: which one gets used is not ours to choose. */
const finder = (local: boolean): LookupFunction => (name, options, done) => lookup(name, { ...options, all: true }, (e, list) => {
  if (e) return done(new NetError(["ENOTFOUND", "ENODATA"].includes(e.code ?? "") ? "not_found" : "unreachable"), "", 4);
  if (!list.length || (!local && !list.every((x) => isPublic(x.address)))) return done(new NetError("private"), "", 4);
  if (options.all) return (done as (e: null, a: typeof list) => void)(null, list);
  done(null, list[0]!.address, list[0]!.family);
});
const closed = (url: URL, local: boolean) => { const host = url.hostname.replace(/^\[|\]$/g, ""); return !["http:", "https:"].includes(url.protocol) || Boolean(url.username || url.password) || (!local && (Boolean(url.port) || (isIP(host) !== 0 && !isPublic(host)))); };
/** Posts to an address a customer typed, under the same rules. The answer's text is never read, and redirects are not followed. */
export function poster({ agent, local = false, timeout = 10_000 }: { agent: string; local?: boolean; timeout?: number }) {
  return (address: string, body: string, headers: Record<string, string>) => new Promise<number>((resolve, reject) => {
    const url = new URL(address); if (closed(url, local)) return reject(new NetError("private"));
    const fail = (e: unknown) => reject(e instanceof NetError ? e : new NetError("unreachable", e instanceof Error ? e.message.slice(0, 200) : ""));
    const req = (url.protocol === "https:" ? https : http)(url, { method: "POST", lookup: finder(local), signal: AbortSignal.timeout(timeout), agent: false, headers: { ...headers, "user-agent": agent, "content-type": "application/json", "content-length": Buffer.byteLength(body) } }, (res) => { resolve(res.statusCode ?? 0); res.destroy(); });
    req.on("error", fail); req.end(body);
  });
}

const MOST = 3_000_000; // bytes, after unpacking
/** `local` is only for tests on a developer's machine: it allows any address and port. */
export function fetcher({ agent, local = false, timeout = 15_000 }: { agent: string; local?: boolean; timeout?: number }): Fetcher {
  const find = finder(local);
  return (address) => new Promise((resolve, reject) => {
    const url = new URL(address); if (closed(url, local)) return reject(new NetError("private"));
    const started = Date.now(); const stop = AbortSignal.timeout(timeout);
    const fail = (e: unknown) => reject(e instanceof NetError ? e : new NetError("unreachable", e instanceof Error ? e.message.slice(0, 200) : ""));
    const req = (url.protocol === "https:" ? https : http)(url, { lookup: find, signal: stop, agent: false, headers: { "user-agent": agent, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8", "accept-encoding": "gzip", "accept-language": "en-IN,en;q=0.8" } }, (res) => {
      const head = (k: string) => String(res.headers[k] ?? ""); const type = head("content-type").toLowerCase();
      const reply = (body: string) => resolve({ url: url.href, status: res.statusCode ?? 0, type, location: res.headers.location ?? null, robots: head("x-robots-tag").toLowerCase(), body, ms: Date.now() - started });
      if (!/html|xml|text\/plain/.test(type) || (res.statusCode ?? 0) >= 300) { reply(""); return void res.destroy(); }
      const parts: Buffer[] = []; let size = 0; const unpack = head("content-encoding") === "gzip" ? res.pipe(createGunzip()) : res;
      const end = () => { const charset = /charset="?([\w-]+)/.exec(type)?.[1] ?? "utf-8"; const all = Buffer.concat(parts); let text: string; try { text = new TextDecoder(charset).decode(all); } catch { text = all.toString("utf8"); } reply(text); };
      unpack.on("data", (d: Buffer) => { size += d.length; parts.push(d); if (size > MOST) { end(); res.destroy(); unpack.destroy(); } }); unpack.on("end", end); unpack.on("error", fail); res.on("error", fail);
    });
    req.on("error", fail); req.end();
  });
}
