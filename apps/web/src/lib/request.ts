import "server-only";
import { headers } from "next/headers";
import { serviceClient } from "./supabase/server";

export async function clientInfo() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  return { ip: /^[0-9a-fA-F.:]+$/.test(ip) ? ip : null, userAgent: h.get("user-agent") ?? "" };
}
/** True when the caller is within the limit. Fails open: a limiter outage must not block sign-ups. */
export async function withinRate(scope: string, max: number, windowSeconds: number, id?: string) {
  const key = `${scope}:${id ?? (await clientInfo()).ip ?? "unknown"}`;
  const { data, error } = await serviceClient().rpc("check_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  return error ? true : data;
}
