import { createPublicKey, verify } from "node:crypto";
/* Amazon SES tells us about bounces and spam complaints through Amazon SNS. Another email service would need a reader of its own, with the same answer. */
export type Feedback = { message: string; kind: "bounced" | "complained" };
export type Notice = { confirm: string } | { feedback: Feedback | null };
type Json = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v : ""), parse = (v: string): Json | null => { try { const j = JSON.parse(v); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; } };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Only Amazon's own address for the region the topic is in. */
export function amazonUrl(value: unknown, topic: string): string | null {
  const region = /^arn:aws:sns:([a-z0-9-]+):\d{12}:[\w-]+$/.exec(topic)?.[1]; if (!region || !URL.canParse(text(value))) return null; const u = new URL(text(value));
  return u.protocol === "https:" && u.host === `sns.${region}.amazonaws.com` && !u.username ? u.href : null;
}
/** Null: not a real notice from our topic. `certificate` fetches the signing certificate. */
export async function readNotice(body: string, topic: string, certificate: (url: string) => Promise<string>): Promise<Notice | null> {
  const n = parse(body); if (!n || n.TopicArn !== topic) return null; const note = n.Type === "Notification"; if (!note && n.Type !== "SubscriptionConfirmation") return null;
  const cert = amazonUrl(n.SigningCertURL, topic), hash = ({ "1": "sha1", "2": "sha256" } as Record<string, string>)[text(n.SignatureVersion)]; if (!cert || !/\.pem$/.test(cert) || !hash) return null;
  const fields = note ? ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"] : ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"];
  const signed = fields.filter((k) => typeof n[k] === "string").map((k) => `${k}\n${n[k]}\n`).join(""); if (!verify(hash, Buffer.from(signed), createPublicKey(await certificate(cert)), Buffer.from(text(n.Signature), "base64"))) return null;
  if (!note) { const confirm = amazonUrl(n.SubscribeURL, topic); return confirm ? { confirm } : null; }
  return { feedback: readEvent(parse(text(n.Message))) };
}
/** Which of our messages it's about. A full mailbox or a slow server isn't a dead address, so only permanent bounces count. */
function readEvent(e: Json | null): Feedback | null {
  const type = text(e?.eventType ?? e?.notificationType), mail = e?.mail as { headers?: { name?: string; value?: string }[] } | undefined;
  const kind = type === "Bounce" && (e!.bounce as Json | undefined)?.bounceType === "Permanent" ? "bounced" : type === "Complaint" && (e!.complaint as Json | undefined)?.complaintFeedbackType !== "not-spam" ? "complained" : null; if (!kind) return null;
  const message = UUID.exec((Array.isArray(mail?.headers) ? mail.headers : []).find((h) => h?.name?.toLowerCase() === "x-vorynto-message")?.value ?? "")?.[0]; return message ? { message, kind } : null;
}
