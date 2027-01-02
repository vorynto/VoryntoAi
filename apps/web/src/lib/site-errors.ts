import "server-only";
import { serviceClient } from "./supabase/server";
/** The shape of the address only: no company, page, form or id. */
export const shape = (path: string) => path.split(/[?#]/)[0]!.split("/").map((p, i, all) => (i > 1 && (/[0-9a-f]{8}-/i.test(p) || /^(app|p|f|e|invite|files)$/.test(all[1]!) && i === 2 || p.length > 40) ? "…" : p)).join("/").slice(0, 200);
/** Keeps an error for the team to see in System Health. It must never cause another one. */
export async function recordError(place: "server" | "browser", path: string, message: string, digest = "") {
  try { const { error } = await serviceClient().rpc("record_site_error", { p_place: place, p_path: path, p_message: message, p_digest: digest, p_release: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) }); if (error) console.error("Error not recorded", error.code); } catch { console.error("Error not recorded"); }
}
