import { date, dateTime, money } from "./format";
import { HELD, STOPPED } from "./autopilot";
/* Turns a stored notification into a sentence and a link. The database keeps only what happened. */
/** Why a running ad needs someone. Each is a code from the database. */
export const AD_TROUBLE: Record<string, string> = { past_end: "Its dates have passed. Stop it if it’s still on, because it’s still spending.", over_total: "More has been spent than was approved.", fast: "It’s spending faster than planned.", nothing: "Money is being spent without a result.", dear: "Results cost more than you wanted.", clicks_only: "People click, but nothing comes of it.", tired: "People are clicking less than before." };
/** Where the thing an approval is about lives. */
export const approvalModule = (type: string) => ({ design: "poster_design", meta_ad: "meta_ads", google_ad: "google_ads", video: "video_studio", email: "email" })[type] ?? "social";
export const NOTICE_KINDS = { lead: ["Leads", "A lead is given to you, or a follow-up is due"], visit: ["Appointments", "One is booked, moved or cancelled, or starts in an hour"], task: ["Tasks", "You get a task, it’s due, or someone comments"], approval: ["Approvals", "Something needs your approval, or yours was answered"], ad: ["Ads", "A running ad spends too much or stops working"], post: ["Social posts", "An approved post is due"], site: ["Website checks", "A check that runs by itself finds something urgent"], automation: ["Automations", "A message from an automation, or one that stopped working"], support: ["Support", "We answered one of your tickets"], chat: ["WhatsApp chats", "A customer writes, needs a person, or a chat is given to you"] } as const;
export type NoticeKind = keyof typeof NOTICE_KINDS;
type Data = Record<string, string | number | boolean | null | undefined>;
type Notice = { text: string; detail?: string; path: string };
const s = (v: unknown) => String(v ?? "");
const events: Record<string, (d: Data) => Notice> = {
  lead_new: (d) => ({ text: `${s(d.name)} is now your lead`, path: `modules/crm/${s(d.lead)}` }),
  lead_follow_up: (d) => ({ text: `Follow up with ${s(d.name)}`, detail: s(d.note), path: `modules/crm/${s(d.lead)}` }),
  visit_booked: (d) => ({ text: d.by === "customer" ? `${s(d.name)} booked ${s(d.title)}` : `New appointment for you: ${s(d.title)} with ${s(d.name)}`, detail: dateTime(s(d.at)), path: `modules/crm/appointments/${s(d.visit)}` }),
  visit_given: (d) => ({ text: `You now take ${s(d.title)} with ${s(d.name)}`, detail: dateTime(s(d.at)), path: `modules/crm/appointments/${s(d.visit)}` }),
  visit_moved: (d) => ({ text: `${d.by === "customer" ? `${s(d.name)} moved ${s(d.title)}` : `${s(d.title)} with ${s(d.name)} was moved`}`, detail: `Now ${dateTime(s(d.at))}`, path: `modules/crm/appointments/${s(d.visit)}` }),
  visit_cancelled: (d) => ({ text: d.by === "customer" ? `${s(d.name)} cancelled ${s(d.title)}` : `${s(d.title)} with ${s(d.name)} was cancelled`, detail: `It was on ${dateTime(s(d.at))}`, path: `modules/crm/appointments/${s(d.visit)}` }),
  visit_soon: (d) => ({ text: `${s(d.title)} with ${s(d.name)} is coming up`, detail: dateTime(s(d.at)), path: `modules/crm/appointments/${s(d.visit)}` }),
  task_assigned: (d) => ({ text: `New task for you: ${s(d.title)}`, detail: d.due ? `Due ${date(`${s(d.due)}T06:00:00Z`)}` : "", path: `tasks/${s(d.task)}` }),
  task_due: (d) => ({ text: `Due today: ${s(d.title)}`, path: `tasks/${s(d.task)}` }),
  task_comment: (d) => ({ text: `New comment on ${s(d.title)}`, path: `tasks/${s(d.task)}` }),
  task_mention: (d) => ({ text: `${s(d.by) || "A teammate"} mentioned you on ${s(d.title)}`, detail: s(d.said), path: `tasks/${s(d.task)}` }),
  task_done: (d) => ({ text: `Done: ${s(d.title)}`, path: `tasks/${s(d.task)}` }),
  approval_requested: (d) => ({ text: `Approval needed: ${s(d.title)}`, path: "approvals" }),
  approval_decided: (d) => ({ text: `${d.approved ? "Approved" : "Changes needed"}: ${s(d.title)}`, detail: s(d.note), path: `modules/${approvalModule(s(d.type))}/${s(d.entity)}` }),
  post_due: (d) => ({ text: `Time to post: ${s(d.title)}`, path: `modules/social/${s(d.post)}` }),
  automation_message: (d) => ({ text: s(d.message), detail: [d.name, `From the automation “${s(d.automation)}”`].filter(Boolean).join(". "), path: d.lead ? `modules/crm/${s(d.lead)}` : "tasks" }),
  autopilot_planned: (d) => ({ text: `Autopilot planned ${d.posts === 1 ? "one post" : `${s(d.posts)} posts`} for ${s(d.brand)}`, detail: d.approves ? "They’re approved by themselves unless one needs you. Look now if you want to change something." : "Each one waits for your approval.", path: `modules/social/plan/${s(d.plan)}` }),
  autopilot_held: (d) => ({ text: d.post ? `“${s(d.title)}” needs you` : `Autopilot needs you for ${s(d.brand)}`, detail: HELD[s(d.why)], path: d.post ? `modules/social/${s(d.post)}` : `modules/social/plan/${s(d.plan)}` }),
  autopilot_stopped: (d) => ({ text: `Autopilot stopped for ${s(d.brand)}`, detail: STOPPED[s(d.why)], path: "modules/social/autopilot" }),
  automation_failed: (d) => ({ text: `An automation needs attention: ${s(d.automation)}`, detail: "One of its runs didn’t finish.", path: `modules/automation/${s(d.id)}` }),
  ad_attention: (d) => ({ text: `An ad needs a look: ${s(d.name)}`, detail: `${AD_TROUBLE[s(d.why)] ?? ""} From the results your team entered.`.trim(), path: `modules/${s(d.platform)}/${s(d.plan)}` }),
  site_problems: (d) => ({ text: `${d.count === 1 ? "Something new to fix" : `${s(d.count)} new things to fix`} on ${s(d.address)}`, detail: "From the website check", path: `modules/seo/${s(d.site)}` }),
  support_reply: (d) => ({ text: `New reply: ${s(d.subject)}`, detail: "From our support team", path: `support/${s(d.ticket)}` }),
  support_solved: (d) => ({ text: `Solved: ${s(d.subject)}`, detail: "Reply within a week if it isn’t.", path: `support/${s(d.ticket)}` }),
  chat_new: (d) => ({ text: `${d.practice ? "Practice: " : ""}${s(d.customer)} wrote on WhatsApp`, path: `modules/whatsapp/${s(d.chat)}` }),
  post_failed: (d) => ({ text: `“${s(d.title)}” couldn’t go out on ${s(d.channel)} by itself`, path: `modules/social/${s(d.post)}` }),
  template_approved: (d) => ({ text: `WhatsApp approved “${s(d.title)}”`, path: `modules/whatsapp/templates/${s(d.template)}` }),
  template_rejected: (d) => ({ text: `WhatsApp didn’t approve “${s(d.title)}”`, path: `modules/whatsapp/templates/${s(d.template)}` }),
  template_refused: (d) => ({ text: `“${s(d.title)}” couldn’t be sent for approval`, path: `modules/whatsapp/templates/${s(d.template)}` }),
  template_paused: (d) => ({ text: `WhatsApp paused “${s(d.title)}”`, path: `modules/whatsapp/templates/${s(d.template)}` }),
  template_disabled: (d) => ({ text: `WhatsApp stopped “${s(d.title)}”`, path: `modules/whatsapp/templates/${s(d.template)}` }),
  chat_needs_person: (d) => ({ text: `${d.practice ? "Practice: " : ""}${s(d.customer)} is waiting for a person`, detail: "On WhatsApp", path: `modules/whatsapp/${s(d.chat)}` }),
  chat_assigned: (d) => ({ text: `The chat with ${s(d.customer)} is now yours`, path: `modules/whatsapp/${s(d.chat)}` }),
  welcome: () => ({ text: "Your workspace is ready", path: "onboarding" }),
  payment_received: () => ({ text: "Payment received", detail: "The invoice is in Billing.", path: "billing" }),
  payment_due: () => ({ text: "Your subscription is due for renewal", path: "billing" }),
  renewal_due: (d) => ({ text: `Your subscription renews on ${date(s(d.ends_at))}`, path: "billing" }),
  autopay_on: () => ({ text: "Automatic renewal is on", path: "billing" }),
  autopay_soon: (d) => ({ text: `${money(Number(d.total_minor), s(d.currency))} will be charged on ${date(s(d.at ?? d.ends_at))}`, detail: "To renew your subscription", path: "billing" }),
  autopay_failed: (d) => ({ text: "The automatic renewal payment didn’t go through", detail: d.again ? "We’ll try again in a day or so. You can also pay now." : "We won’t try again. Please pay it yourself.", path: "billing" }),
  autopay_limit: () => ({ text: "Please renew your subscription yourself this time", detail: "It’s above the limit you approved for automatic charges.", path: "billing" }),
  autopay_stopped: () => ({ text: "Automatic renewal is off", path: "billing" }),
  page_taken_down: (d) => ({ text: `We took a landing page down: ${s(d.title)}`, detail: s(d.note), path: `modules/landing_pages/${s(d.page)}` }),
  page_address_on: (d) => ({ text: `${s(d.host)} is connected`, detail: "Open it once to check. Your page links use it from then on.", path: "modules/landing_pages/address" }),
  page_address_off: (d) => ({ text: `${s(d.host)} no longer shows your pages`, detail: d.why === "lost" ? "Someone else proved that the name is theirs." : s(d.note), path: "modules/landing_pages/address" }),
  page_allowed: (d) => ({ text: `You can publish this page again: ${s(d.title)}`, path: `modules/landing_pages/${s(d.page)}` }),
  subscription_suspended: () => ({ text: "This workspace is now read-only", detail: "Renew to start working again.", path: "billing" }),
  trial_ending: (d) => ({ text: `Your trial ends on ${date(s(d.ends_at))}`, path: "billing" }),
  trial_expired: () => ({ text: "Your trial has ended", path: "billing" }),
  upgrade_requested: (d) => ({ text: `${s(d.requested_by) || "A teammate"} asked for ${s(d.feature)}`, path: "billing" }),
};
export const describeNotice = (event: string, data: unknown): Notice => events[event]?.((data ?? {}) as Data) ?? { text: "Something changed", path: "" };
export const knownEvents = Object.keys(events);
