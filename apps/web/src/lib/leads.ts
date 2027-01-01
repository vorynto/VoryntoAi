/* Words and file formats for the lead module. Rules live in the database. */
export const SOURCES = { form: "Enquiry form", phone: "Phone call", whatsapp: "WhatsApp", walk_in: "Walk-in", referral: "Referral", website: "Website", social: "Social media", meta_ads: "Meta ads", google_ads: "Google ads", event: "Event", other: "Other" } as const;
export const CONSENT = { unknown: "Not asked", granted: "Agreed to be contacted", declined: "Asked not to be contacted" } as const;
export const CONTACT = { call: "Called", whatsapp: "Sent a WhatsApp message", email: "Emailed", meeting: "Met", note: "Note only" } as const;
export const label = (o: Record<string, string>, k: string) => o[k] ?? k;
/* The database works out the score. These are only its words. */
export const HEAT = { hot: { name: "Hot", from: 70, to: 100 }, warm: { name: "Warm", from: 40, to: 69 }, cold: { name: "Cold", from: 0, to: 39 } } as const;
export type Heat = keyof typeof HEAT;
export const heat = (score: number): Heat => (score >= HEAT.hot.from ? "hot" : score >= HEAT.warm.from ? "warm" : "cold");
export const SCORE_REASONS: Record<string, string> = { start: "An open lead", direct: "Came to you directly", online: "Asked online, or came from an ad", again: "Asked more than once", met: "You’ve met", called: "You’ve spoken on the phone", further: "Past the first stage", interest: "Said what they want", value: "Has a value", agreed: "Agreed to be contacted", reach: "Gave a phone number and an email", fresh: "In touch in the last 3 days", recent: "In touch in the last 2 weeks", quiet: "Quiet for over a month" };
/** What a person may pick. The enquiry form sets its own source. */
export const sourceOptions = (current?: string) => Object.entries(SOURCES).filter(([k]) => k !== "form" || current === "form").map(([value, l]) => ({ value, label: l }));

/** "₹2,50,000.50" to paise. Null when empty, undefined when it isn't an amount. */
export function toPaise(v: string): string | null | undefined {
  const t = v.replace(/₹|rs\.?|inr|,|\s/gi, ""); if (!t) return null;
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(t); return m ? String(Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"))) : undefined;
}
export const fromPaise = (n: number | null) => (n === null ? "" : n % 100 ? (n / 100).toFixed(2) : String(n / 100));

/** Reads CSV with quotes, line breaks inside quotes, and commas, semicolons or tabs between columns. Empty rows are dropped. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, ""); const first = s.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const endRow = () => { row.push(cell); cell = ""; if (row.some((c) => c.trim())) rows.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; } else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") endRow(); else if (c === "\r") { if (s[i + 1] !== "\n") endRow(); } else cell += c;
  }
  if (cell || row.length) endRow();
  // Our own export puts ' before text a spreadsheet would run as a formula.
  return rows.map((r) => r.map((c) => c.trim().replace(/^'(?=[=+\-@])/, "")));
}
export const toCsv = (rows: (string | number | null)[][]) => "\uFEFF" + rows.map((r) => r.map((v) => {
  let t = v === null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d ()-]+$/.test(t)) t = `'${t}`; // a phone number is harmless, a formula is not
  return /[",\n\r;]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}).join(",")).join("\r\n") + "\r\n";

export const FIELDS = { name: "Name", phone: "Phone", email: "Email", city: "City", interest: "Interested in", value: "Value in rupees", campaign: "Campaign", ad_set: "Ad set", ad: "Advertisement", note: "Note" } as const;
export type LeadField = keyof typeof FIELDS;
const hints: [LeadField, RegExp][] = [["ad_set", /ad ?set/], ["campaign", /campaign/], ["ad", /^ad( name)?$|advert/], ["email", /e ?mail/], ["phone", /phone|mobile|whats|contact (no|num)|^contact$/], ["name", /name/], ["city", /city|town|location|area/], ["value", /value|budget|amount/], ["interest", /interest|product|service|requirement|project/], ["note", /note|remark|comment|message/]];
/** A first guess at what each column holds. Each field is used once. */
export function guessColumns(header: string[]): (LeadField | "")[] {
  const used = new Set<LeadField>();
  return header.map((h) => { const t = h.toLowerCase().replace(/[_-]+/g, " ").trim(); const f = hints.find(([k, re]) => !used.has(k) && re.test(t))?.[0]; if (!f) return ""; used.add(f); return f; });
}
