/** Asks the site to run its recurring work: trials, renewals, post reminders and email retries. Returns what went wrong, or null. */
export async function runSchedule(siteUrl: string, secret: string): Promise<string | null> {
  try {
    const r = await fetch(new URL("/api/cron/lifecycle", siteUrl), { method: "POST", redirect: "error", headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(120_000) });
    await r.body?.cancel(); return r.ok ? null : `HTTP ${r.status}`;
  } catch (e) { return e instanceof Error ? e.message.slice(0, 300) : "unknown"; }
}
