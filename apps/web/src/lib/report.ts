/* What the marketing report shows, shared by the page and the CSV. The database does all the counting. */
import { isDay } from "./calendar";
import { fromPaise, label, SOURCES } from "./leads";
export type Totals = { leads: number; won: number; won_value: number; won_without_value: number; spend: number; spend_entries: number; spend_estimated: boolean; views: number; clicks: number; enquiries: number; posts: number; posters: number };
export type Line = { key: string; leads: number; won: number; won_value: number; spend: number; estimated: boolean };
export type Report = {
  from: string; to: string; previous_from: string; previous_to: string; made_at: string; now: Totals; before: Totals; days: { day: string; leads: number }[]; channels: Line[]; campaigns: Line[];
  pages: { id: string; name: string; views: number; clicks: number; enquiries: number }[]; posts: { name: string; n: number }[];
  people: { name: string | null; leads: number; waiting: number; won: number; won_value: number }[] | null; latest: Record<"leads" | "pages" | "posts" | "spend", string | null>;
};
export const SPEND_SOURCES = ["meta_ads", "google_ads", "social", "website", "whatsapp", "event", "referral", "other"] as const;

const DAY = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
/** Ready-made periods. They end yesterday or today as people expect: "last 30 days" includes today. */
export function presets(today: string) {
  const month = `${today.slice(0, 7)}-01`; const lastEnd = addDays(month, -1);
  return [{ label: "Last 7 days", from: addDays(today, -6), to: today }, { label: "Last 30 days", from: addDays(today, -29), to: today }, { label: "Last 90 days", from: addDays(today, -89), to: today }, { label: "This month", from: month, to: today }, { label: "Last month", from: `${lastEnd.slice(0, 7)}-01`, to: lastEnd }];
}
/** The period asked for, or the last 30 days. `wrong` says the one asked for can't be used. */
export function period(from: unknown, to: unknown, today: string): { from: string; to: string; wrong: boolean } {
  if (isDay(from) && isDay(to) && from <= to && to <= today && from >= "2020-01-01" && daysBetween(from, to) <= 366) return { from, to, wrong: false };
  return { from: addDays(today, -29), to: today, wrong: Boolean(from || to) };
}
/** Days grouped so the chart stays readable: days up to a month, weeks up to half a year, then calendar months. */
export function buckets(days: Report["days"]): { from: string; to: string; leads: number }[] {
  const out: { key: string; from: string; to: string; leads: number }[] = [];
  days.forEach((d, i) => { const key = days.length <= 31 ? d.day : days.length <= 184 ? String(Math.floor(i / 7)) : d.day.slice(0, 7); const last = out.at(-1); if (last?.key === key) { last.to = d.day; last.leads += d.leads; } else out.push({ key, from: d.day, to: d.day, leads: d.leads }); });
  return out.map(({ from, to, leads }) => ({ from, to, leads }));
}
/** A round number at or above the largest bar, and even, so the middle line is a whole number too. */
export function axisTop(max: number) { if (max <= 2) return 2; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 6, 8, 10].map((m) => m * p).find((v) => v >= max && v % 2 === 0) ?? 10 * p; }
export function change(now: number, before: number): string {
  if (now === before) return "Same as before"; if (!before) return "None before";
  const p = Math.round((Math.abs(now - before) / before) * 100); return `${now > before ? "Up" : "Down"} ${p ? `${p}%` : "less than 1%"}`;
}
export const costPerLead = (spend: number, leads: number) => (spend && leads ? Math.round(spend / leads) : null);
/** "3.2" means ₹3.20 of sales for every ₹1 spent. */
export const salesPerRupee = (won: number, spend: number) => (spend && won ? (won / spend).toFixed(won / spend < 10 ? 1 : 0) : null);

/** Every table in the report, one under another. Money is in rupees. */
export function reportRows(r: Report, about: { company: string; brand: string }): (string | number | null)[][] {
  const t = r.now, b = r.before, money = (n: number | null) => fromPaise(n); const spent = (n: number, est: boolean) => (n ? (est ? "Estimated" : "Entered by hand") : "Not entered");
  const lines = (head: string, l: Line[], name: (k: string) => string) => [[], [head, "New leads", "Sales won", "Sales value in rupees", "Spend in rupees", "Cost per lead in rupees", "Spend is"], ...l.map((c) => [name(c.key), c.leads, c.won, money(c.won_value), c.spend ? money(c.spend) : null, money(costPerLead(c.spend, c.leads)), spent(c.spend, c.estimated)])];
  return [["Marketing report", about.company], ["Brand", about.brand], ["From", r.from], ["To", r.to], ["Compared with", `${r.previous_from} to ${r.previous_to}`], [],
    ["Figure", "This period", "Period before", "How it is known"],
    ["New leads", t.leads, b.leads, "Measured"], ["Sales won", t.won, b.won, "Measured"], ["Sales value in rupees", money(t.won_value), money(b.won_value), "Entered on leads"], ["Sales without a value", t.won_without_value, b.won_without_value, "Measured"],
    ["Advertising spend in rupees", t.spend ? money(t.spend) : null, b.spend ? money(b.spend) : null, spent(t.spend, t.spend_estimated || b.spend_estimated)], ["Cost per lead in rupees", money(costPerLead(t.spend, t.leads)), money(costPerLead(b.spend, b.leads)), t.spend ? "Calculated" : "Not available"],
    ["Landing page views", t.views, b.views, "Measured, approximate"], ["Landing page button presses", t.clicks, b.clicks, "Measured, approximate"], ["Landing page enquiries", t.enquiries, b.enquiries, "Measured"], ["Posts marked as posted", t.posts, b.posts, "Recorded by your team"], ["Posters made", t.posters, b.posters, "Measured"],
    ...lines("Channel", r.channels, (k) => label(SOURCES, k)), ...lines("Campaign", r.campaigns, (k) => k),
    [], ["Landing page", "Views", "Button presses", "Enquiries"], ...r.pages.map((p) => [p.name, p.views, p.clicks, p.enquiries]), [], ["Posts by channel", "Posted"], ...r.posts.map((p) => [p.name, p.n]),
    ...(r.people ? [[], ["Person", "New leads", "Not contacted", "Sales won", "Sales value in rupees"], ...r.people.map((p) => [p.name ?? "No owner", p.leads, p.waiting, p.won, money(p.won_value)])] : []), [], ["Day", "New leads"], ...r.days.map((d) => [d.day, d.leads])];
}
