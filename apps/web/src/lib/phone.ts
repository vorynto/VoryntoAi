/* What the phone app may ask for. It talks only to this site, which holds the keys and passes on exactly these calls. The database decides who may do what, as it does for the website. */
/** The oldest app that still works with this site. Raise it only when an old app would do harm. */
export const OLDEST_APP = 1;
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const calls: [string, RegExp, Kind][] = [
  ["POST", /^auth\/v1\/token$/, "token"], ["GET", /^auth\/v1\/user$/, "session"], ["POST", /^auth\/v1\/logout$/, "session"],
  ["POST", new RegExp(`^auth/v1/factors/${uuid}/challenge$`), "session"], ["POST", new RegExp(`^auth/v1/factors/${uuid}/verify$`), "code"],
  ["GET", /^rest\/v1\/[a-z_]+$/, "data"], ["HEAD", /^rest\/v1\/[a-z_]+$/, "data"], ["POST", /^rest\/v1\/rpc\/[a-z_]+$/, "action"],
];
export type Kind = "token" | "session" | "code" | "data" | "action";
export const allowed = (method: string, path: string): Kind | null => calls.find(([m, re]) => m === method && re.test(path))?.[2] ?? null;
/** A signed-in person's token, or null. Only its shape is checked here; Supabase checks the signature. */
export const bearer = (header: string | null): string | null => /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(header ?? "")?.[1] ?? null;
export function personOf(token: string): string | null {
  try { const sub = (JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8")) as { sub?: unknown }).sub; return typeof sub === "string" && new RegExp(`^${uuid}$`).test(sub) ? sub : null; } catch { return null; }
}
