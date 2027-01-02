import { z } from "zod";
/* Reads Meta's WhatsApp webhooks, and holds the words the inbox shows. No secrets here. */
const loose = z.array(z.unknown()).catch([]).default([]);
const envelope = z.object({ object: z.literal("whatsapp_business_account"), entry: z.array(z.object({ id: z.string().optional(), changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })) });
const value = z.object({ metadata: z.object({ phone_number_id: z.string() }), contacts: loose, messages: loose, statuses: loose });
const contact = z.object({ wa_id: z.string().optional(), user_id: z.string().optional(), profile: z.object({ name: z.string().optional() }).optional() });
const caption = z.object({ caption: z.string().optional() }).optional(), title = z.object({ title: z.string() }).optional();
const message = z.object({
  id: z.string().min(1), from: z.string().optional(), from_user_id: z.string().max(200).optional(), timestamp: z.string(), type: z.string(), text: z.object({ body: z.string() }).optional(), button: z.object({ text: z.string() }).optional(),
  interactive: z.object({ button_reply: title, list_reply: title }).optional(), image: caption, video: caption, document: caption,
});
const status = z.object({ id: z.string().min(1), status: z.string(), errors: z.array(z.object({ code: z.number() })).optional() });
const approval = z.object({ event: z.string().optional(), message_template_id: z.union([z.string(), z.number()]).transform(String), message_template_name: z.string(), message_template_category: z.string().optional(), new_category: z.string().optional(), reason: z.string().nullish() });
export type TemplateNews = { waba: string; id: string; name: string; status: string; category: string; reason: string };
export type Received = { to: string; contact: string | null; phone: string | null; name: string; id: string; kind: string; body: string; at: string };
export type Delivery = { id: string; status: "sent" | "delivered" | "read" | "failed"; error: string | null };
/** Null when this isn't a WhatsApp webhook at all. One odd message inside never hides the others. */
export function readWebhook(json: unknown): { messages: Received[]; deliveries: Delivery[]; templates: TemplateNews[] } | null {
  const e = envelope.safeParse(json); if (!e.success) return null; const messages: Received[] = [], deliveries: Delivery[] = [], templates: TemplateNews[] = [];
  for (const c of e.data.entry.flatMap((x) => x.changes.map((y) => ({ ...y, waba: x.id ?? "" })))) {
    if (c.field === "message_template_status_update" || c.field === "template_category_update") { const r = approval.safeParse(c.value); if (r.success) templates.push({ waba: c.waba, id: r.data.message_template_id, name: r.data.message_template_name, status: r.data.event ?? "", category: r.data.new_category ?? r.data.message_template_category ?? "", reason: r.data.reason ?? "" }); continue; }
    const v = c.field === "messages" ? value.safeParse(c.value) : null; if (!v?.success) continue;
    const people = v.data.contacts.flatMap((x) => { const r = contact.safeParse(x); return r.success ? [r.data] : []; });
    for (const raw of v.data.messages) {
      const r = message.safeParse(raw); if (!r.success) continue; const m = r.data; if (m.type === "reaction" || m.type === "system") continue; // a thumbs-up or a changed number needs no answer
      const phone = m.from && /^\d{7,15}$/.test(m.from) ? m.from : null, id = m.from_user_id || null; if (!phone && !id) continue;
      const seconds = Number(m.timestamp), words = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
      messages.push({ to: v.data.metadata.phone_number_id, contact: id, phone, name: people.find((p) => (id && p.user_id === id) || (phone && p.wa_id === phone))?.profile?.name ?? "", id: m.id, kind: words !== undefined ? "text" : m.type.slice(0, 40) || "unsupported", body: words ?? m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? "", at: new Date(Number.isFinite(seconds) && seconds > 0 && seconds < 1e11 ? seconds * 1000 : Date.now()).toISOString() });
    }
    for (const raw of v.data.statuses) { const r = status.safeParse(raw); if (!r.success) continue; const s = r.data.status === "played" ? "read" : r.data.status; if (s === "sent" || s === "delivered" || s === "read" || s === "failed") deliveries.push({ id: r.data.id, status: s, error: s === "failed" ? `meta:${r.data.errors?.[0]?.code ?? 0}` : null }); }
  }
  return { messages, deliveries, templates };
}

export const MODES = { ai: ["Assistant answers", "It replies from your saved facts and passes the rest to a person"], assist: ["Assistant drafts", "It suggests a reply and a person sends it"], human: ["People only", "Your team writes every reply"] } as const;
export type Mode = keyof typeof MODES;
export const REASONS: Record<string, string> = {
  asked: "They asked for a person", unsure: "The assistant wasn’t sure of the answer", no_ai: "The assistant couldn’t write a reply", failed: "The assistant’s reply failed", media: "They sent something the assistant can’t read", late: "This message arrived late",
  opted_out: "They said STOP earlier and have now written again", limit: "Your plan’s conversations are used up", not_sent: "A message didn’t reach them",
};
/** Why a message didn't go out, in words. */
export function sendError(code: string | null): string {
  if (code === "unsure") return "We couldn’t confirm it was sent. Check before sending it again."; if (code === "too_late") return "It waited too long, or they said STOP, so it wasn’t sent.";
  const n = Number(code?.split(":")[1]); if (n === 131047) return "More than 24 hours have passed since they last wrote."; if (n === 131050) return "They asked WhatsApp to stop offers from you."; if (n === 131049) return "WhatsApp held this back, because they get many offers. Try again in a day or two."; if (n >= 132000 && n < 132100) return "WhatsApp no longer accepts this template. Check it under Templates.";
  if ([131026, 130403, 131021].includes(n)) return "WhatsApp can’t deliver to this person.";
  if ([0, 3, 10, 190, 131005].includes(n) || (n >= 200 && n < 300)) return "WhatsApp refused our connection. Contact support."; return "WhatsApp didn’t accept this message.";
}
export const KIND: Record<string, string> = { image: "A picture", video: "A video", audio: "A voice message", document: "A document", sticker: "A sticker", location: "A location", contacts: "A contact" };
/** Whether we may still write to them, and until when. The database checks it again. */
export const windowEnds = (last: string | null) => (last ? new Date(new Date(last).getTime() + 24 * 3_600_000) : null);

/* ---- templates ---- */
export const LANGUAGES: Record<string, string> = { en: "English", en_US: "English (US)", en_GB: "English (UK)", ta: "Tamil", hi: "Hindi", te: "Telugu", kn: "Kannada", ml: "Malayalam", mr: "Marathi", gu: "Gujarati", bn: "Bengali" };
export const CATEGORIES = { utility: ["Update", "About something they already did: an order, a booking, a payment"], marketing: ["Offer", "Anything that promotes or sells. A STOP button is added"] } as const;
export type Category = keyof typeof CATEGORIES;
export const TEMPLATE_STATUS: Record<string, [string, "good" | "warn" | "danger" | "neutral"]> = { draft: ["Draft", "neutral"], submitting: ["Being sent for approval", "warn"], pending: ["Waiting for WhatsApp", "warn"], approved: ["Approved", "good"], rejected: ["Not approved", "danger"], paused: ["Paused by WhatsApp", "warn"], disabled: ["Stopped by WhatsApp", "danger"] };
/** Why WhatsApp said no, in words. */
export function templateReason(r: string): string {
  const words: Record<string, string> = { ABUSIVE_CONTENT: "WhatsApp found the words threatening or abusive.", INCORRECT_CATEGORY: "WhatsApp thinks this is an offer, not an update. Make a copy and choose Offer.", INVALID_FORMAT: "Something about the blanks or the layout isn’t allowed.", PROMOTIONAL: "WhatsApp found it too promotional for an update.", SCAM: "WhatsApp thinks it looks like a scam.", TAG_CONTENT_MISMATCH: "The words don’t fit the language or the kind you chose.", unsure: "We couldn’t reach WhatsApp. Try again.", "meta:190": "WhatsApp refused our connection. Contact support." };
  return words[r] ?? (r.startsWith("meta:2388") ? "WhatsApp refused the wording or the blanks. Use more words around the blanks, and check the examples." : r ? "WhatsApp didn’t accept it." : "");
}
/** The blanks in a text, in order: 1, 2, 3… */
export const blanks = (body: string) => [...new Set([...body.matchAll(/\{\{([1-9])\}\}/g)].map((m) => Number(m[1])))].sort();
export const fillTemplate = (body: string, values: string[]) => body.replace(/\{\{([1-9])\}\}/g, (all, n: string) => values[Number(n) - 1]?.trim() || all);
