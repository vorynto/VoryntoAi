export const money = (minor: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
export const number = (n: number) => new Intl.NumberFormat("en-IN").format(n);
/** A quota in its natural unit. Storage is counted in MB and shown in GB. */
export const quantity = (n: number, unit?: string) => (unit === "MB" ? (n >= 1024 ? `${number(Math.round(n / 102.4) / 10)} GB` : `${number(n)} MB`) : number(n));
export const date = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(d)) : "—";
export const dateTime = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(d)) : "—";
export const INTERVALS = { monthly: "Monthly", quarterly: "Quarterly", annual: "Annual" } as const;
export type Interval = keyof typeof INTERVALS;
export const isInterval = (v: unknown): v is Interval => typeof v === "string" && v in INTERVALS;
export const intervalMonths = { monthly: 1, quarterly: 3, annual: 12 } as const;
export const intervalUnit = { monthly: "month", quarterly: "quarter", annual: "year" } as const;
/** Only same-site paths: blocks open redirects such as //evil.com or /\evil.com. */
export const safeNext = (v: unknown, fallback = "/app") =>
  typeof v === "string" && /^\/(?![/\\])/.test(v) && !/[\\\u0000-\u001f]/.test(v) ? v : fallback;
/** "Growth Plan (2027)" to "growth-plan-2027". Empty when nothing in it can be used. */
export const toCode = (v: string, sep: "-" | "_" = "-") => v.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(sep === "_" ? /[^a-z0-9]+/g : /[^a-z0-9_]+/g, sep).replace(/^[-_]+/, "").slice(0, 40).replace(/[-_]+$/, "");
export const humanize = (s: string) => s.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
