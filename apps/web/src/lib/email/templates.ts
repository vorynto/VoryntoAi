import { date, money } from "@/lib/format";
import { approvalModule } from "@/lib/notices";

type Payload = Record<string, string | number | boolean | null | undefined>;
type Mail = { subject: string; heading: string; body: string[]; cta?: { label: string; path: string } };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const templates: Record<string, (p: Payload, product: string) => Mail> = {
  welcome: (p, product) => ({ subject: `${p.company} is ready on ${product}`, heading: "Your workspace is ready", body: [`${p.company} now has its own private workspace. Start by telling us about the business: it takes about three minutes.`], cta: { label: "Open workspace", path: `/app/${p.slug}/onboarding` } }),
  invitation: (p, product) => ({ subject: `Join ${p.company} on ${product}`, heading: `Join ${p.company}`, body: [`${p.invited_by || "An administrator"} invited you to the ${p.company} workspace on ${product}.`, "The invitation expires in 7 days and only works for this email address."], cta: { label: "Accept invitation", path: `/invite/${p.token}` } }),
  payment_received: (p) => ({ subject: `Payment received: ${money(Number(p.total_minor), String(p.currency))}`, heading: "Payment received", body: [`We received ${money(Number(p.total_minor), String(p.currency))} for ${p.company}. Your invoice is in Billing.`], cta: { label: "View invoice", path: `/app/${p.slug}/billing` } }),
  payment_due: (p) => ({ subject: `Payment due for ${p.company}`, heading: "Your subscription is due for renewal", body: ["Your paid period has ended. Everything keeps working for a few more days while you renew.", "If it isn’t renewed, the workspace becomes read-only. Nothing is deleted."], cta: { label: "Renew now", path: `/app/${p.slug}/billing` } }),
  renewal_due: (p) => ({ subject: `${p.company} renews on ${date(String(p.ends_at))}`, heading: "Renewal coming up", body: [`The current period for ${p.company} ends on ${date(String(p.ends_at))}. Renew any time before then to avoid interruption. We don’t charge you automatically.`], cta: { label: "Review and renew", path: `/app/${p.slug}/billing` } }),
  subscription_suspended: (p) => ({ subject: `${p.company} is now read-only`, heading: "Workspace is read-only", body: ["The grace period has ended. Your data is safe and you can still view it. Choose a plan to start working again."], cta: { label: "Reactivate", path: `/app/${p.slug}/billing` } }),
  trial_ending: (p) => ({ subject: `Your trial ends on ${date(String(p.ends_at))}`, heading: "Your trial is ending", body: [`Choose a plan by ${date(String(p.ends_at))} to keep working without a break.`], cta: { label: "Choose a plan", path: `/app/${p.slug}/billing` } }),
  trial_expired: (p) => ({ subject: "Your trial has ended", heading: "Your trial has ended", body: ["Your workspace is now read-only and everything in it is saved. Choose a plan to pick up where you left off."], cta: { label: "Choose a plan", path: `/app/${p.slug}/billing` } }),
  post_due: (p) => ({ subject: `Time to post: ${p.title}`, heading: "This post is due", body: [`“${p.title}” is approved and its time has come. Copy the captions, post them from your accounts, then mark them as posted.`], cta: { label: "Open the post", path: `/app/${p.slug}/modules/social/${p.post}` } }),
  lead_new: (p) => ({ subject: `New lead: ${p.name}`, heading: "A lead is waiting for you", body: [`${p.name} is now yours to follow up. A quick first call makes the biggest difference.`], cta: { label: "Open the lead", path: `/app/${p.slug}/modules/crm/${p.lead}` } }),
  lead_follow_up: (p) => ({ subject: `Follow up with ${p.name}`, heading: `Time to follow up with ${p.name}`, body: [p.note ? `You planned: ${p.note}` : "You planned a follow-up for now."], cta: { label: "Open the lead", path: `/app/${p.slug}/modules/crm/${p.lead}` } }),
  automation_message: (p) => ({ subject: String(p.message), heading: String(p.message), body: [...(p.lead ? [`About ${p.name}.`] : []), `Sent by the automation “${p.automation}”.`], cta: p.lead ? { label: "Open the lead", path: `/app/${p.slug}/modules/crm/${p.lead}` } : { label: "Open your workspace", path: `/app/${p.slug}` } }),
  automation_failed: (p) => ({ subject: `An automation needs attention: ${p.automation}`, heading: "An automation didn’t finish", body: [`“${p.automation}” stopped partway. Open it to see which step and why. You’ll get at most one of these a day for each automation.`], cta: { label: "See what happened", path: `/app/${p.slug}/modules/automation/${p.id}` } }),
  task_assigned: (p) => ({ subject: `New task: ${p.title}`, heading: "You have a new task", body: [String(p.title), ...(p.due ? [`Due ${date(`${p.due}T06:00:00Z`)}.`] : [])], cta: { label: "Open the task", path: `/app/${p.slug}/tasks/${p.task}` } }),
  task_due: (p) => ({ subject: `Due today: ${p.title}`, heading: "This task is due", body: [String(p.title)], cta: { label: "Open the task", path: `/app/${p.slug}/tasks/${p.task}` } }),
  chat_needs_person: (p) => ({ subject: `${p.customer} is waiting on WhatsApp`, heading: "A customer needs a person", body: [`${p.customer} wrote to you on WhatsApp and needs an answer from your team.`], cta: { label: "Open the chat", path: `/app/${p.slug}/modules/whatsapp/${p.chat}` } }),
  approval_requested: (p) => ({ subject: `Approval needed: ${p.title}`, heading: "Something needs your approval", body: [`“${p.title}” is waiting for you.`], cta: { label: "Review it", path: `/app/${p.slug}/approvals` } }),
  approval_decided: (p) => ({ subject: `${p.approved ? "Approved" : "Changes needed"}: ${p.title}`, heading: p.approved ? "It’s approved" : "Changes needed", body: [`“${p.title}” ${p.approved ? "was approved." : "needs changes."}`, ...(p.note ? [`Note: ${p.note}`] : [])], cta: { label: "Open it", path: `/app/${p.slug}/modules/${approvalModule(String(p.type))}/${p.entity}` } }),
  support_reply: (p) => ({ subject: `Reply to your ticket ${p.number}: ${p.subject}`, heading: "Our support team replied", body: [`There’s a new reply on “${p.subject}”. Open the ticket to read it and answer.`], cta: { label: "Open the ticket", path: `/app/${p.slug}/support/${p.ticket}` } }),
  support_solved: (p) => ({ subject: `Solved: ${p.subject}`, heading: "We think this is solved", body: [`We answered “${p.subject}” and marked it as solved. If something is still wrong, reply on the ticket within a week and it opens again.`], cta: { label: "Read the answer", path: `/app/${p.slug}/support/${p.ticket}` } }),
  support_ticket: (p) => ({ subject: `${p.urgent ? "Urgent: " : ""}Ticket ${p.number} from ${p.company}`, heading: String(p.subject), body: [`${p.company} opened ticket ${p.number}.`], cta: { label: "Open the ticket", path: `/admin/support/${p.ticket}` } }),
  support_message: (p) => ({ subject: `Ticket ${p.number}: new message from ${p.company}`, heading: String(p.subject), body: [`${p.company} wrote on ticket ${p.number}.`], cta: { label: "Open the ticket", path: `/admin/support/${p.ticket}` } }),
  support_assigned: (p) => ({ subject: `Ticket ${p.number} is now yours`, heading: String(p.subject), body: [`Ticket ${p.number} from ${p.company} was given to you.`], cta: { label: "Open the ticket", path: `/admin/support/${p.ticket}` } }),
  support_late: (p) => ({ subject: `Late: ticket ${p.number} from ${p.company}`, heading: "This reply is late", body: [`${p.company} is still waiting on “${p.subject}”.`], cta: { label: "Open the ticket", path: `/admin/support/${p.ticket}` } }),
  lead_limit: (p) => ({ subject: `${p.company} has used its leads for this month`, heading: "Your enquiry forms are closed", body: ["You’ve used every new lead in your plan this month, so your enquiry forms are telling visitors to contact you another way.", "Add more leads to open them again now, or they reopen when your next month starts."], cta: { label: "See options", path: `/app/${p.slug}/billing` } }),
  upgrade_requested: (p) => ({ subject: `${p.requested_by} asked for ${p.feature}`, heading: `Request for ${p.feature}`, body: [`${p.requested_by} would like ${p.feature} added to the ${p.company} workspace.`], cta: { label: "See options", path: `/app/${p.slug}/billing` } }),
};

export function renderEmail(template: string, payload: Payload, ctx: { product: string; siteUrl: string }) {
  const make = templates[template];
  if (!make) throw new Error(`Unknown email template: ${template}`);
  const m = make(payload, ctx.product);
  const url = m.cta && `${ctx.siteUrl}${m.cta.path}`;
  return {
    subject: m.subject.replace(/[\r\n]+/g, " "),
    text: [m.heading, ...m.body, url && `${m.cta!.label}: ${url}`, ctx.product].filter(Boolean).join("\n\n"),
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 20px;color:#0b2536"><h1 style="font-size:22px;margin:0 0 12px">${esc(m.heading)}</h1>${m.body.map((b) => `<p style="font-size:15px;line-height:1.6;margin:0 0 16px">${esc(b)}</p>`).join("")}${url ? `<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;background:#0f3d56;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${esc(m.cta!.label)}</a></p>` : ""}<p style="font-size:13px;color:#4a6475;margin:28px 0 0">${esc(ctx.product)}</p></div>`,
  };
}
