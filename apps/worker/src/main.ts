/** Background worker. Runs beside the web app, takes jobs from the database queue, and can be scaled by starting more copies. */
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { hostname } from "node:os";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { useFonts } from "@vorynto/poster";
import { writeAds, type AdsJob } from "./ads.ts";
import type { Run } from "./ask.ts";
import { takeTurn, type CallJob } from "./call.ts";
import { answerHelp, type HelpJob } from "./help.ts";
import { DocumentError } from "./document.ts";
import { readApart } from "./document-thread.ts";
import { planCommand, type CommandJob } from "./command.ts";
import { writeEmail, type EmailJob } from "./email.ts";
import { mailer, type Mail } from "./mail.ts";
import { fetcher, poster } from "./net.ts";
import { caller, pageKeys, publish, readLead, type LeadWork, type PostOut } from "./meta.ts";
import { planMonth, type MonthJob } from "./month.ts";
import { writePost, type PostJob } from "./post.ts";
import { makePoster, type PosterJob } from "./poster.ts";
import { providersFromEnv } from "./providers.ts";
import { writeReply, type ChatJob } from "./reply.ts";
import { MediaError, renderVideo, type RenderJob } from "./render-video.ts";
import { runSchedule } from "./schedule.ts";
import { BOT, checkSite, SiteError, type SiteJob } from "./site.ts";
import { writeScript, type ScriptJob } from "./video.ts";
import { deliver, type Delivery } from "./webhook.ts";
import { sendWhatsApp, type Outgoing, type TemplateWork, workTemplate } from "./whatsapp.ts";

const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`${k} is not set`); process.exit(1); } return v; };
const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const providers = providersFromEnv(process.env); const name = `${hostname()}-${randomUUID().slice(0, 8)}`;
const slots = Math.min(8, Math.max(1, Number(process.env.WORKER_CONCURRENCY) || 2)); const LEASE = 600;
useFonts(fileURLToPath(new URL("../../../packages/poster/fonts", import.meta.url)));

// Logs carry ids and error text, never briefs or copy.
const log = (event: string, data: object = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), worker: name, event, ...data }));
async function rpc<T>(fn: string, args: object): Promise<T> { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data as T; }
let stopping = false; const wake = new AbortController();
const sleep = (ms: number) => new Promise<void>((r) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); wake.signal.removeEventListener("abort", done); r(); } wake.signal.addEventListener("abort", done); if (stopping) done(); });

async function load(path: string) {
  const { data, error } = await db.storage.from("brand-assets").download(path);
  if (error || !data) throw new Error("asset_unavailable");
  return `data:${data.type};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
}
const LARGE = "brand-media";
/** Sounds and videos go straight to disk, a piece at a time. */
async function save(path: string, to: string) {
  const { data, error } = await db.storage.from(LARGE).createSignedUrl(path, 600); if (error || !data) throw new Error("asset_unavailable");
  const r = await fetch(data.signedUrl); if (!r.ok || !r.body) throw new Error("asset_unavailable"); await pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(to));
}
/** Makes the file and stores it. A retry writes over what an earlier try left. */
async function makeVideo(job: RenderJob & { save_to: string }) {
  const m = await renderVideo(job, { picture: load, save, signal: AbortSignal.timeout((LEASE - 60) * 1000) });
  try {
    const up = await db.storage.from(LARGE).upload(job.save_to, createReadStream(m.file), { contentType: "video/mp4", upsert: true, duplex: "half" }); if (up.error) throw new Error(`upload: ${up.error.message}`);
    const pic = await db.storage.from("brand-assets").upload(job.save_to, m.cover, { contentType: "image/jpeg", upsert: true }); if (pic.error) throw new Error(`upload: ${pic.error.message}`);
    return { p_bytes: m.bytes + m.cover.length, p_hash: m.hash, p_seconds: m.seconds, p_notes: m.notes };
  } finally { await m.clean(); }
}
type Job = (PosterJob & { kind: "poster.generate" }) | (PostJob & { kind: "post.write" }) | (SiteJob & { kind: "site.check" }) | (CommandJob & { kind: "command.plan" }) | (MonthJob & { kind: "post.plan" }) | (ChatJob & { kind: "whatsapp.reply" }) | (CallJob & { kind: "call.turn" }) | (HelpJob & { kind: "help.answer" }) | { kind: "document.read"; id: string; token: string; tenant_id: string; attempt: number; document: { path: string; mime: string; name: string } | null } | (AdsJob & { kind: "ads.write" }) | (EmailJob & { kind: "email.write" }) | (ScriptJob & { kind: "video.write" }) | (RenderJob & { kind: "video.render"; save_to: string });
// Only a worker beside a local database may open addresses inside its own network. Anywhere else that would let a customer reach our machines.
const local = ["127.0.0.1", "localhost"].includes(new URL(need("NEXT_PUBLIC_SUPABASE_URL")).hostname);
const fetchPage = fetcher({ agent: `Mozilla/5.0 (compatible; ${BOT}/1.0; +${process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai.vorynto.com"}/help)`, local });
const record = (job: Job, agent: string, task: string) => (r: Run) => rpc<void>("record_ai_run", { p_tenant: job.tenant_id, p_job: job.id, p_agent: agent, p_task: task, p_provider: r.provider, p_model: r.model, p_status: r.status, p_error: r.error, p_input_tokens: r.usage.inputTokens, p_output_tokens: r.usage.outputTokens, p_latency_ms: r.ms });
/** Does the work and stores it. Returns who wrote the words, and false for `kept` when the job was cancelled or handed to another worker meanwhile. */
async function run(job: Job): Promise<{ kept: boolean; made_with?: string }> {
  const lock = { p_job: job.id, p_token: job.token };
  if (job.kind === "post.write") {
    const p = await writePost(job, { providers, log: record(job, "content_writer", "post.captions") });
    return { kept: await rpc("complete_post_job", { ...lock, p_captions: p.captions, p_made_with: p.made_with }), made_with: p.made_with };
  }
  if (job.kind === "site.check") return { kept: await rpc("complete_site_check", { ...lock, p_result: await checkSite(job, { fetch: fetchPage, pause: local ? 0 : 300 }) }) };
  if (job.kind === "command.plan") {
    const p = await planCommand(job, { providers, log: record(job, "orchestrator", "command.plan") });
    return { kept: await rpc("complete_command_job", { ...lock, p_reply: p.reply, p_steps: p.steps, p_elsewhere: p.elsewhere, p_made_with: p.made_with }), made_with: p.made_with };
  }
  if (job.kind === "post.plan") {
    const m = await planMonth(job, { providers, log: record(job, "content_writer", "post.plan") });
    return { kept: await rpc("complete_post_plan_job", { ...lock, p_posts: m.posts, p_made_with: m.made_with }), made_with: m.made_with };
  }
  if (job.kind === "whatsapp.reply") {
    const r = await writeReply(job, { providers, log: record(job, "whatsapp_assistant", "whatsapp.reply") });
    return { kept: await rpc("complete_chat_job", { ...lock, p_action: r.action, p_text: r.text, p_facts: r.facts, p_made_with: r.made_with }), made_with: r.made_with };
  }
  if (job.kind === "call.turn") {
    const c = await takeTurn(job, { providers, log: record(job, "voice_assistant", "call.turn") });
    return { kept: await rpc("complete_call_turn", { ...lock, p_wants: c.wants, p_answered: c.answered, p_asked: c.asked, p_reply: c.reply, p_facts: c.facts, p_made_with: c.made_with }), made_with: c.made_with };
  }
  if (job.kind === "help.answer") {
    const h = await answerHelp(job, { providers, log: record(job, "support_assistant", "help.answer") });
    return { kept: await rpc("complete_help_answer", { ...lock, p_answer: h.answer, p_articles: h.articles, p_made_with: h.made_with }), made_with: h.made_with };
  }
  if (job.kind === "document.read") {
    if (!job.document) throw new Error("asset_unavailable"); const { data, error } = await db.storage.from(LARGE).download(job.document.path); if (error || !data) throw new Error("asset_unavailable");
    const d = await readApart({ bytes: new Uint8Array(await data.arrayBuffer()), mime: job.document.mime, name: job.document.name });
    return { kept: await rpc("complete_document", { ...lock, p_parts: d.parts, p_notes: d.notes }) };
  }
  if (job.kind === "ads.write") {
    const a = await writeAds(job, { providers, log: record(job, "ads_specialist", "ads.copy") });
    return { kept: await rpc("complete_ads_job", { ...lock, p_content: a.content ?? {}, p_made_with: a.made_with }), made_with: a.made_with };
  }
  if (job.kind === "email.write") {
    const e = await writeEmail(job, { providers, log: record(job, "email_marketer", "email.copy") });
    return { kept: await rpc("complete_email_job", { ...lock, p_email: e.email, p_made_with: e.made_with }), made_with: e.made_with };
  }
  if (job.kind === "video.write") {
    const v = await writeScript(job, { providers, log: record(job, "video_producer", "video.script") });
    return { kept: await rpc("complete_video_script", { ...lock, p_document: v.document ?? {}, p_made_with: v.made_with }), made_with: v.made_with };
  }
  if (job.kind === "video.render") return { kept: await rpc("complete_video_render", { ...lock, ...(await makeVideo(job)) }) };
  if (job.kind !== "poster.generate") throw new Error("unknown job kind"); // the database is newer than this worker
  const options = await makePoster(job, { providers, load, log: record(job, "graphic_designer", "poster.copy") });
  return { kept: await rpc("complete_poster_job", { ...lock, p_versions: options }), made_with: options[0]?.made_with };
}
async function handle(job: Job) {
  const started = Date.now();
  try {
    const { kept, made_with } = await run(job);
    log(kept ? "job.done" : "job.dropped", { job: job.id, kind: job.kind, ms: Date.now() - started, made_with });
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    const outcome = await rpc<string>("fail_ai_job", { p_job: job.id, p_token: job.token, p_error: e instanceof SiteError || e instanceof MediaError || e instanceof DocumentError || detail === "asset_unavailable" ? detail : "internal", p_retry: !(e instanceof MediaError) && !(e instanceof DocumentError) && (!(e instanceof SiteError) || e.retry) });
    log("job.error", { job: job.id, kind: job.kind, attempt: job.attempt, outcome, detail: detail.slice(0, 300) });
  }
}
async function slot() {
  let wait = 1000;
  while (!stopping) {
    try {
      const job = await rpc<Job | null>("claim_ai_job", { p_worker: name, p_lease_seconds: LEASE });
      if (job) { await handle(job); wait = 1000; continue; }
      wait = 1000;
    } catch (e) { log("queue.error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); wait = Math.min(wait * 2, 30_000); }
    await sleep(wait);
  }
}
/** Passes WhatsApp templates on for approval and asks what became of them. */
async function templates(token: string) {
  while (!stopping) {
    try {
      const t = await rpc<TemplateWork | null>("claim_whatsapp_template", {}); if (!t) { await sleep(5000); continue; }
      const r = await workTemplate(t, { token, base: process.env.WHATSAPP_API_URL });
      await rpc("finish_whatsapp_template", { p_template: t.id, p_outcome: r.outcome, p_provider_id: r.provider_id, p_status: r.status, p_category: r.category, p_reason: r.reason }); log("whatsapp.template", { template: t.id, did: t.do, outcome: r.outcome, status: r.status, detail: r.reason });
    } catch (e) { log("whatsapp.template_error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
  }
}
/** Sends queued WhatsApp messages, one at a time. Runs only where Meta's token is set. */
async function sender(token: string) {
  while (!stopping) {
    try {
      const m = await rpc<Outgoing | null>("claim_whatsapp_message", {}); if (!m) { await sleep(1000); continue; }
      const r = await sendWhatsApp(m, { token, base: process.env.WHATSAPP_API_URL });
      await rpc("finish_whatsapp_message", { p_message: m.id, p_provider_id: r.id, p_error: r.error, p_retry: r.retry }); log(r.id ? "whatsapp.sent" : "whatsapp.error", { message: m.id, detail: r.error });
    } catch (e) { log("whatsapp.queue_error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
  }
}
/** Publishes approved posts that are due, and reads new leads, on Pages shared with our Meta business. Runs only where Meta's token is set. */
function metaWork(token: string) {
  const call = caller(process.env.META_API_URL), keys = pageKeys(call, token), files = db.storage.from("brand-assets");
  const share = async (path: string, file: Buffer) => { const up = await files.upload(path, file, { contentType: "image/jpeg", upsert: true }); if (up.error) throw new Error(up.error.message); const { data, error } = await files.createSignedUrl(path, 3600); if (error || !data) throw new Error("asset_unavailable"); return data.signedUrl; };
  const posts = async () => {
    while (!stopping) {
      try {
        const p = await rpc<PostOut | null>("claim_social_post", {}); if (!p) { await sleep(5000); continue; } const lock = { p_delivery: p.id, p_token: p.token };
        const r = await publish(p, { call, keys, load, share, unshare: async (path) => { await files.remove([path]); }, note: (c) => rpc<boolean>("note_post_container", { ...lock, p_container: c }) });
        await rpc("finish_social_post", { ...lock, p_outcome: r.outcome, p_url: r.url, p_error: r.error }); log("social.post", { delivery: p.id, channel: p.channel, outcome: r.outcome, detail: r.error });
      } catch (e) { log("social.error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
    }
  };
  const leads = async () => {
    while (!stopping) {
      try {
        const w = await rpc<LeadWork | null>("claim_meta_lead", {}); if (!w) { await sleep(5000); continue; }
        const r = await readLead(w, { call, keys }), kept = await rpc<string>("finish_meta_lead", { p_source: w.source, p_external: w.lead, p_token: w.token, p_outcome: r.outcome, p_lead: r.lead, p_message: r.message, p_error: r.error }); log("meta.lead", { source: w.source, outcome: kept, detail: r.error });
      } catch (e) { log("meta.lead_error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
    }
  };
  return [posts(), leads()];
}
const mail = process.env.MARKETING_SMTP_URL && process.env.MARKETING_EMAIL_FROM ? mailer(process.env.MARKETING_SMTP_URL, process.env.MARKETING_EMAIL_FROM, need("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "")) : null;
/** Sends marketing emails one at a time, no faster than the service allows. */
async function mailSender(send: NonNullable<typeof mail>) {
  const gap = 1000 / Math.min(50, Math.max(0.1, Number(process.env.MARKETING_EMAILS_PER_SECOND) || 5));
  while (!stopping) {
    try {
      const m = await rpc<Mail | null>("claim_email_message", {}); if (!m) { await sleep(2000); continue; }
      const r = await send(m); await rpc("finish_email_message", { p_message: m.id, p_outcome: r.outcome, p_error: r.error });
      if (r.outcome !== "sent") log("email.error", { message: m.id, outcome: r.outcome, detail: r.error }); await sleep(r.rest ? 30_000 : gap);
    } catch (e) { log("email.queue_error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
  }
}
const postOut = poster({ agent: `Vorynto-Webhook/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai.vorynto.com"}/help)`, local });
/** Passes leads on to companies' own systems. Three at a time, so a slow one doesn't hold up everyone else. */
async function hookSender() {
  while (!stopping) {
    try {
      const d = await rpc<Delivery | null>("claim_webhook", {}); if (!d) { await sleep(2000); continue; }
      const r = await deliver(d, postOut); await rpc("finish_webhook", { p_delivery: d.id, p_code: r.code, p_error: r.error, p_retry: r.retry }); log(r.error ? "webhook.error" : "webhook.sent", { delivery: d.id, code: r.code, detail: r.error });
    } catch (e) { log("webhook.queue_error", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" }); await sleep(10_000); }
  }
}
const beat = () => rpc("ai_worker_heartbeat", { p_worker: name, p_configured: [...providers.keys(), ...(mail ? ["email"] : [])] }).catch(() => log("heartbeat.error"));

for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { if (!stopping) log("worker.stopping"); stopping = true; wake.abort(); });
await beat(); const timer = setInterval(beat, 30_000);
// For hosts without a scheduler of their own. Several workers may do this at once: the site's job is safe to repeat.
let schedule: NodeJS.Timeout | undefined;
if (process.env.WORKER_RUNS_SCHEDULE === "true") {
  const site = need("NEXT_PUBLIC_SITE_URL"), secret = need("CRON_SECRET");
  const tick = async () => { const failed = await runSchedule(site, secret); log(failed ? "schedule.error" : "schedule.done", failed ? { detail: failed } : {}); };
  void tick(); schedule = setInterval(tick, 300_000);
}
log("worker.started", { slots, providers: [...providers.keys()] });
await Promise.all([...Array.from({ length: slots }, slot), ...(process.env.WHATSAPP_TOKEN ? [sender(process.env.WHATSAPP_TOKEN), templates(process.env.WHATSAPP_TOKEN)] : []), ...(process.env.META_TOKEN ? metaWork(process.env.META_TOKEN) : []), ...(mail ? [mailSender(mail)] : []), ...Array.from({ length: 3 }, hookSender)]);
clearInterval(timer); clearInterval(schedule); log("worker.stopped");
