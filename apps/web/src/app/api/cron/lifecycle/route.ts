import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { dispatchEmails } from "@/lib/email/dispatch";
import { env } from "@/lib/env";
import { clearOldVideos, clearStaleUploads } from "@/lib/media-store";
import { runAutopay } from "@/lib/payments/autopay";
import { dispatchPushes } from "@/lib/push";
import { serviceClient } from "@/lib/supabase/server";
const digest = (s: string) => createHash("sha256").update(s).digest();
/** Call every 5 minutes. Safe to run twice at once. */
export async function POST(req: Request) {
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${env().CRON_SECRET}`))) return new Response(null, { status: 401 });
  const { data, error } = await serviceClient().rpc("run_subscription_lifecycle");
  if (error) console.error("Lifecycle run failed", error);
  const autopay = await runAutopay().catch((e: Error) => { console.error("Automatic renewals failed", e.message); return "failed" as const; });
  const pilots = await serviceClient().rpc("run_autopilots"); if (pilots.error) console.error("Autopilot run failed", pilots.error);
  const posts = await serviceClient().rpc("run_auto_posts"); if (posts.error) console.error("Automatic posting run failed", posts.error);
  const due = await serviceClient().rpc("run_post_reminders"); if (due.error) console.error("Post reminders failed", due.error);
  const leads = await serviceClient().rpc("run_lead_reminders"); if (leads.error) console.error("Lead reminders failed", leads.error);
  const visits = await serviceClient().rpc("run_appointment_reminders"); if (visits.error) console.error("Appointment reminders failed", visits.error);
  const automations = await serviceClient().rpc("run_automations"); if (automations.error) console.error("Automations failed", automations.error);
  const tasks = await serviceClient().rpc("run_task_reminders"); if (tasks.error) console.error("Task reminders failed", tasks.error);
  const support = await serviceClient().rpc("run_support"); if (support.error) console.error("Support run failed", support.error);
  const sites = await serviceClient().rpc("run_site_checks"); if (sites.error) console.error("Website checks not started", sites.error);
  const ads = await serviceClient().rpc("run_ad_alerts"); if (ads.error) console.error("Ad alerts failed", ads.error);
  const scores = await serviceClient().rpc("run_lead_scores"); if (scores.error) console.error("Lead scores failed", scores.error); // a stale score is no reason to report the run as failed
  // Without an email service, reports wait instead of piling up unsent.
  const reports = env().SMTP_URL ? await serviceClient().rpc("run_report_mails") : { data: 0, error: null }; if (reports.error) console.error("Reports by email failed", reports.error);
  const uploads = await clearStaleUploads().catch((e: Error) => { console.error("Unfinished uploads not cleared", e.message); return "failed"; });
  const videos = await clearOldVideos().catch((e: Error) => { console.error("Old videos not cleared", e.message); return "failed"; });
  const [email, push] = await Promise.all([dispatchEmails(100), dispatchPushes(500).catch((e: Error) => { console.error("Alerts on phones failed", e.message); return "failed" as const; })]);
  return NextResponse.json({ uploads, videos, lifecycle: error ? "failed" : data, autopay, auto_posts: posts.error ? "failed" : posts.data, reminders: due.error ? "failed" : due.data, lead_reminders: leads.error ? "failed" : leads.data, appointment_reminders: visits.error ? "failed" : visits.data, task_reminders: tasks.error ? "failed" : tasks.data, support: support.error ? "failed" : support.data, site_checks: sites.error ? "failed" : sites.data, report_mails: reports.error ? "failed" : reports.data, lead_scores: scores.error ? "failed" : scores.data, automations: automations.error ? "failed" : automations.data, ad_alerts: ads.error ? "failed" : ads.data, email, push }, { status: error || autopay === "failed" || posts.error || due.error || leads.error || visits.error || tasks.error || automations.error || support.error || sites.error || reports.error || ads.error || push === "failed" ? 500 : 200 });
}
