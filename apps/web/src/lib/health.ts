import "server-only";
import { env } from "./env";
import { anonClient } from "./supabase/server";
export async function checkHealth() {
  const e = env();
  const [db, auth] = await Promise.all([
    anonClient().rpc("get_public_catalog").then((r) => !r.error, () => false),
    fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }, cache: "no-store", signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false),
  ]);
  return { ok: db && auth, checks: { Database: db, "Sign-in": auth } };
}
