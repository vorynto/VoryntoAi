import { z } from "zod";
/* Reads Meta's WhatsApp webhooks, and holds the words the inbox shows. No secrets here. */
const loose = z.array(z.unknown()).catch([]).default([]);
const envelope = z.object({ object: z.literal("whatsapp_business_account"), entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })) });
const value = z.object({ metadata: z.object({ phone_number_id: z.string() }), contacts: loose, messages: loose, statuses: loose });
const contact = z.object({ wa_id: z.string().optional(), user_id: z.string().optional(), profile: z.object({ name: z.string().optional() }).optional() });
const caption = z.object({ caption: z.string().optional() }).optional(), title = z.object({ title: z.string() }).optional();
const message = z.object({
  id: z.string().min(1), from: z.string().optional(), from_user_id: z.string().max(200).optional(), timestamp: z.string(), type: z.string(), text: z.object({ body: z.string() }).optional(), button: z.object({ text: z.string() }).optional(),
  interactive: z.object({ button_reply: title, list_reply: title }).optional(), image: caption, video: caption, document: caption,
});
const status = z.object({ id: z.string().min(1), status: z.string(), errors: z.array(z.object({ code: z.number() })).optional() });
export type Received = { to: string; contact: string | null; phone: string | null; name: string; id: string; kind: string; body: string; at: string };
export type Delivery = { id: string; status: "sent" | "delivered" | "read" | "failed"; error: string | null };
/** Null when this isn't a WhatsApp webhook at all. One odd message inside never hides the others. */
export function readWebhook(json: unknown): { messages: Received[]; deliveries: Delivery[] } | null {
  const e = envelope.safeParse(json); if (!e.success) return null; const messages: Received[] = [], deliveries: Delivery[] = [];
  for (const c of e.data.entry.flatMap((x) => x.changes)) {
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
  return { messages, deliveries };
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
  const n = Number(code?.split(":")[1]); if (n === 131047) return "More than 24 hours have passed since they last wrote."; if ([131026, 130403, 131021].includes(n)) return "WhatsApp can’t deliver to this person.";
  if ([0, 3, 10, 190, 131005].includes(n) || (n >= 200 && n < 300)) return "WhatsApp refused our connection. Contact support."; return "WhatsApp didn’t accept this message.";
}
export const KIND: Record<string, string> = { image: "A picture", video: "A video", audio: "A voice message", document: "A document", sticker: "A sticker", location: "A location", contacts: "A contact" };
/** Whether we may still write to them, and until when. The database checks it again. */
export const windowEnds = (last: string | null) => (last ? new Date(new Date(last).getTime() + 24 * 3_600_000) : null);
