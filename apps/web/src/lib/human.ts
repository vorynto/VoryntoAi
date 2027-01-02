import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import { solved } from "./human-puzzle";
import { withinRate } from "./request";
/* Protects public forms without an outside service and without knowing anything about the visitor. */
const LIFE = 15 * 60_000;
const sign = (v: string) => createHmac("sha256", env().CRON_SECRET).update(`human-check:${v}`).digest("base64url");
export const newChallenge = (now = Date.now()) => { const v = `${now + LIFE}.${randomBytes(12).toString("base64url")}`; return `${v}.${sign(v)}`; };
/** Each answer works once. Call it last, just before the work, so a typing mistake doesn't use it up. */
export async function isHuman(data: FormData, now = Date.now()): Promise<boolean> {
  const [challenge = "", answers = ""] = String(data.get("human") ?? "").slice(0, 400).split("|"), m = challenge.match(/^(\d{13}\.([\w-]{16}))\.([\w-]{43})$/); if (!m) return false;
  const good = Buffer.from(sign(m[1]!)), given = Buffer.from(m[3]!); if (good.length !== given.length || !timingSafeEqual(good, given) || Number(m[1]!.slice(0, 13)) < now) return false;
  return (await solved(challenge, answers)) && withinRate("human", 1, 3600, m[2]!);
}
export const NOT_HUMAN = { error: "We couldn’t check that a person sent this. Press the button again. If it keeps happening, reload the page and make sure JavaScript is on." };
