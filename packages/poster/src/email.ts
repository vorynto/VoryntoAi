import { z } from "zod";
import { clip } from "./copy.ts";
import { LANGUAGES, type Language } from "./model.ts";

/** Marketing emails: the blocks a person arranges, and the page they become. The database holds the same limits. */
export const EMAIL_BLOCKS = { heading: "Heading", text: "Text", offer: "Offer or price", button: "Button", image: "Picture", divider: "Line" } as const;
export type EmailBlockType = keyof typeof EMAIL_BLOCKS;
const block = z.object({ type: z.enum(Object.keys(EMAIL_BLOCKS) as [EmailBlockType, ...EmailBlockType[]]), text: z.string().default(""), link: z.string().default(""), image: z.string().nullable().default(null) });
export type EmailBlock = z.infer<typeof block>;
export const emailContentSchema = z.object({ blocks: z.array(block) });
export type EmailContent = z.infer<typeof emailContentSchema>;
export const emailBlock = (type: EmailBlockType, rest: Partial<EmailBlock> = {}): EmailBlock => ({ type, text: "", link: "", image: null, ...rest });

/** Ready-made arrangements. A slot is filled from the person's words, or left for them to fill in. "extra" blocks start empty. */
type Slot = "hello" | "heading" | "text" | "offer" | "button" | "image" | "divider" | "extra_heading" | "extra_text";
export const EMAIL_DESIGNS = {
  simple: { name: "Simple", about: "A heading, your text and a button.", slots: ["heading", "text", "offer", "button"] },
  picture: { name: "Picture first", about: "A large picture above your words.", slots: ["image", "heading", "text", "offer", "button"] },
  offer: { name: "Offer first", about: "The price or offer before anything else.", slots: ["offer", "button", "divider", "heading", "text"] },
  letter: { name: "Letter", about: "Reads like a note from a person.", slots: ["hello", "text", "offer", "button"] },
  invitation: { name: "Invitation", about: "A heading, a picture, and the details between two lines.", slots: ["heading", "image", "divider", "text", "offer", "divider", "button"] },
  news: { name: "News", about: "One main story and two shorter ones you fill in.", slots: ["image", "heading", "text", "offer", "button", "divider", "extra_heading", "extra_text", "divider", "extra_heading", "extra_text"] },
} as const satisfies Record<string, { name: string; about: string; slots: readonly Slot[] }>;
export type EmailDesign = keyof typeof EMAIL_DESIGNS;

const line = (max: number) => z.string().trim().max(max).default("");
export const emailBriefSchema = z.object({
  about: z.string().trim().min(5, "Say what the email is about, in at least a few words.").max(1000, "Keep the description under 1,000 characters."),
  offer: line(200), button: line(40), link: z.string().trim().max(490).regex(/^(https?:\/\/\S+)?$/i, "The link has to start with https://").default(""), language: z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]), design: z.enum(Object.keys(EMAIL_DESIGNS) as [EmailDesign, ...EmailDesign[]]).default("simple"),
});
export type EmailBrief = z.infer<typeof emailBriefSchema>;
/** Puts words together with the offer and link, which are always as typed. */
export const assembleEmail = (b: EmailBrief, w: { heading: string; text: string; button: string }): EmailContent => ({
  blocks: EMAIL_DESIGNS[b.design].slots.flatMap((s: Slot): EmailBlock[] => s === "heading" ? (w.heading ? [emailBlock("heading", { text: w.heading })] : []) : s === "text" ? [emailBlock("text", { text: w.text })] : s === "offer" ? (b.offer ? [emailBlock("offer", { text: b.offer })] : [])
    : s === "button" ? (b.link ? [emailBlock("button", { text: b.button || w.button, link: b.link })] : []) : s === "hello" ? (b.language === "en" ? [emailBlock("text", { text: "Hi {name}," })] : []) : [emailBlock(s === "extra_heading" ? "heading" : s === "extra_text" ? "text" : s)]),
});
/** A starting point with no AI: the customer's own words. */
export function emailByRules(b: EmailBrief): { subject: string; preview: string; content: EmailContent } {
  const [first = b.about, ...rest] = b.about.match(/[^.!?।\n]+[.!?।\n]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [b.about]; const title = clip(first.replace(/[.।]$/, ""), 70);
  return { subject: title, preview: b.offer && !title.includes(b.offer) ? clip(b.offer, 120) : "", content: assembleEmail(b, { heading: title, text: rest.length && (EMAIL_DESIGNS[b.design].slots as readonly Slot[]).includes("heading") ? b.about.slice(b.about.indexOf(first) + first.length).trim() || b.about : b.about, button: b.language === "en" ? "See more" : "" }) };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** {name} becomes the person's first name, or a plain word when we don't have one. */
export const personal = (s: string, name: string) => s.replace(/\{name\}/gi, name.trim().split(/\s+/)[0] || "there");
const hex = (c: string | null | undefined) => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c! : "#0f3d56");
/** Black or white, whichever reads better on this colour. */
function ink(c: string) { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#0f1216" : "#ffffff"; }

export type EmailParts = { subject: string; preview: string; content: EmailContent; name: string; brand: { name: string; color: string | null }; address: string; logo: string | null; test?: boolean };
export type EmailLinks = { picture: (asset: string) => string; link: (block: number, url: string) => string; stop: string };
/** Tables and inline styles, because that is what mail programs understand. */
export function renderEmailCampaign(m: EmailParts, at: EmailLinks): { subject: string; html: string; text: string } {
  const color = hex(m.brand.color), p = (s: string) => esc(personal(s, m.name)).replace(/\r?\n/g, "<br>"), font = "font-family:Arial,Helvetica,sans-serif;"; const row = (inner: string) => `<tr><td style="padding:0 32px 20px;${font}font-size:16px;line-height:1.6;color:#22282f">${inner}</td></tr>`;
  const html = m.content.blocks.map((b, i) => {
    if (b.type === "divider") return row(`<hr style="border:0;border-top:1px solid #dfe3e8;margin:4px 0">`);
    if (b.type === "image") return b.image ? row(((img) => (b.link ? `<a href="${esc(at.link(i, b.link))}">${img}</a>` : img))(`<img src="${esc(at.picture(b.image))}" alt="${esc(personal(b.text, m.name))}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:8px">`)) : "";
    if (!b.text.trim()) return "";
    if (b.type === "heading") return row(`<h1 style="margin:0;${font}font-size:26px;line-height:1.25;color:#12171c">${p(b.text)}</h1>`);
    if (b.type === "offer") return row(`<div style="border-left:4px solid ${color};background:#f3f6f8;padding:14px 18px;font-size:19px;font-weight:bold;color:#12171c">${p(b.text)}</div>`);
    if (b.type === "button") return b.link ? row(`<a href="${esc(at.link(i, b.link))}" style="display:inline-block;background:${color};color:${ink(color)};padding:13px 26px;border-radius:8px;font-weight:bold;text-decoration:none">${p(b.text)}</a>`) : "";
    return row(p(b.text));
  }).join("");
  const text = m.content.blocks.map((b, i) => { const t = personal(b.text, m.name).trim(); return b.type === "divider" ? "---" : b.type === "button" ? (b.link ? `${t}: ${at.link(i, b.link)}` : "") : b.type === "image" ? "" : t; }).filter(Boolean).join("\n\n");
  const subject = `${m.test ? "[Test] " : ""}${personal(m.subject, m.name)}`.replace(/[\r\n]+/g, " "); const why = `You get this because you agreed to emails from ${m.brand.name}.`;
  return {
    subject, text: `${text}\n\n--\n${why}\nUnsubscribe: ${at.stop}\n${m.brand.name}, ${m.address}`,
    html: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head><body style="margin:0;background:#eef1f4"><div style="display:none;max-height:0;overflow:hidden">${p(m.preview)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f4"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;border-top:5px solid ${color}"><tr><td style="padding:26px 32px 20px;${font}font-size:18px;font-weight:bold;color:#12171c">${m.logo ? `<img src="${esc(at.picture(m.logo))}" alt="${esc(m.brand.name)}" height="44" style="display:block;height:44px;width:auto;max-width:220px;border:0">` : esc(m.brand.name)}</td></tr>${html}<tr><td style="padding:18px 32px 26px;border-top:1px solid #dfe3e8;${font}font-size:13px;line-height:1.6;color:#59636e">${esc(why)}<br><a href="${esc(at.stop)}" style="color:#59636e">Unsubscribe</a><br>${esc(m.brand.name)}, ${esc(m.address).replace(/\r?\n/g, ", ")}</td></tr></table></td></tr></table></body></html>`,
  };
}
/** What still has to be done before it can go for approval. */
export function emailProblems(m: { subject: string; content: EmailContent }, sender: boolean): string[] {
  const b = m.content.blocks, out: string[] = []; if (m.subject.trim().length < 3) out.push("Write a subject."); if (!b.some((x) => x.type === "text" && x.text.trim().length >= 5)) out.push("Add some text.");
  if (b.some((x) => x.type === "button" && (!x.text.trim() || !x.link))) out.push("Give each button words and a link."); if (b.some((x) => x.type === "image" && !x.image)) out.push("Choose a picture for each picture block."); if (!sender) out.push("Fill in the sender details."); return out;
}
