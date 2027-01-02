import { Readable } from "node:stream";
import { renderEmailCampaign, type EmailContent } from "@vorynto/poster";
import nodemailer, { type Transporter } from "nodemailer";

/** Marketing mail, through a service of its own. Anything that speaks SMTP fits: Amazon SES, Brevo, Resend and others. */
export type Mail = { id: string; to: string; name: string; token: string; test: boolean; email: string; subject: string; preview: string; content: EmailContent; from_name: string; reply_to: string; address: string; brand: { name: string; color: string | null }; logo: string | null };
export type Outcome = { outcome: "sent" | "retry" | "bounced" | "failed"; error: string | null; /** the service itself is in trouble, so wait before the next one */ rest?: boolean };

export function compose(m: Mail, site: string, from: string) {
  const at = `${site}/e/${m.token}`;
  return {
    from: { name: m.from_name, address: from }, to: m.to, replyTo: m.reply_to, messageId: `<${m.id}@${from.split("@")[1]}>`,
    // Gmail and Yahoo ask senders of bulk mail for both. Mail programs show their own unsubscribe button from them.
    headers: { "List-Unsubscribe": `<${at}/stop>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click", "X-Vorynto-Message": m.id }, // the last one tells us which message a later bounce is about
    ...renderEmailCampaign({ ...m, name: m.name, test: m.test }, { picture: (id) => `${site}/e/picture/${m.email}/${id}`, link: (n) => `${at}/go/${n}`, stop: at }),
  };
}
type SmtpError = { responseCode?: number; command?: string; code?: string; message?: string };
/** What an error means for this message. `handed`: its text had started going across, so silence can mean it arrived, and it's never tried again. */
export function readError(e: unknown, handed = false): Outcome {
  const { responseCode: n, command = "", code = "", message = "" } = (e ?? {}) as SmtpError; const error = `${n ?? code} ${command}`.trim() || message.slice(0, 80) || "unknown"; // never the reply text: it can hold the address
  if (code === "EAUTH") return { outcome: "retry", error, rest: true };
  if (n && n >= 500) return { outcome: command === "RCPT TO" && [550, 551, 553].includes(n) ? "bounced" : "failed", error };
  if (n) return { outcome: "retry", error, rest: n === 421 || n === 454 };
  if (handed) return { outcome: "failed", error: "unsure", rest: true };
  return code === "EMESSAGE" || code === "EENVELOPE" ? { outcome: "failed", error } : { outcome: "retry", error, rest: true };
}
export function mailer(url: string, from: string, site: string): (m: Mail) => Promise<Outcome> {
  const post: Transporter = nodemailer.createTransport(url, { disableFileAccess: true, disableUrlAccess: true } as object); let handed = false; // one message at a time
  // The body is read only once the other side has said "go ahead", so the first read marks the point of no return.
  post.use("stream", (mail, done) => { mail.message.processFunc((body) => Readable.from((async function* () { handed = true; yield* body as AsyncIterable<Buffer>; })())); done(); });
  return async (m) => { handed = false; try { await post.sendMail(compose(m, site, from)); return { outcome: "sent", error: null }; } catch (e) { return readError(e, handed); } };
}
