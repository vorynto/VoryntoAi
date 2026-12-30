import "server-only";
import type { StepKind } from "@vorynto/poster/plan";
import type { Workspace } from "@/lib/session";
export type Step = { id: string; kind: StepKind; title: string; details: Record<string, unknown>; status: string; result_id: string | null; error: string | null };
export type Result = { href: string; label: string; tone: "good" | "warn" | "danger" | "neutral"; busy: boolean };
/** Where each finished step is now. A person only gets what their role lets them read. */
export async function getResults(w: Workspace, steps: Step[]): Promise<Map<string, Result>> {
  const ids = (k: StepKind) => steps.filter((s) => s.kind === k && s.result_id).map((s) => s.result_id!); const base = `/app/${w.tenant.slug}`, out = new Map<string, Result>();
  const [designs, posts, tasks, entries, checks] = await Promise.all([
    w.db.from("designs").select("id, status").in("id", ids("poster")), w.db.from("social_posts").select("id, status").in("id", ids("post")), w.db.from("tasks").select("id, status").in("id", ids("task")),
    w.db.from("calendar_entries").select("id, from_day").in("id", ids("calendar")), w.db.from("site_checks").select("id, status, site_id").in("id", ids("site_check")),
  ]);
  for (const r of [designs, posts, tasks, entries, checks]) if (r.error) throw new Error(r.error.message);
  const made = (status: string): Omit<Result, "href"> => status === "generating" ? { label: "Being made", tone: "neutral", busy: true } : status === "failed" ? { label: "Didn’t work", tone: "danger", busy: false } : status === "in_review" ? { label: "Waiting for approval", tone: "warn", busy: false } : status === "changes_requested" ? { label: "Changes asked for", tone: "warn", busy: false } : ["approved", "posted", "skipped"].includes(status) ? { label: "Approved", tone: "good", busy: false } : ["cancelled", "archived"].includes(status) ? { label: status === "cancelled" ? "Cancelled" : "Archived", tone: "neutral", busy: false } : { label: "Draft is ready", tone: "good", busy: false };
  for (const d of designs.data ?? []) out.set(d.id, { href: `${base}/modules/poster_design/${d.id}`, ...made(d.status) });
  for (const p of posts.data ?? []) out.set(p.id, { href: `${base}/modules/social/${p.id}`, ...made(p.status) });
  for (const t of tasks.data ?? []) out.set(t.id, { href: `${base}/tasks/${t.id}`, label: t.status === "done" ? "Done" : "Added", tone: "good", busy: false });
  for (const e of entries.data ?? []) out.set(e.id, { href: `${base}/calendar?month=${e.from_day.slice(0, 7)}`, label: "Added", tone: "good", busy: false });
  for (const c of checks.data ?? []) out.set(c.id, { href: `${base}/modules/seo/${c.site_id}`, ...(c.status === "running" ? { label: "Checking", tone: "neutral" as const, busy: true } : c.status === "done" ? { label: "Checked", tone: "good" as const, busy: false } : { label: "Didn’t finish", tone: "warn" as const, busy: false }) });
  return out;
}
