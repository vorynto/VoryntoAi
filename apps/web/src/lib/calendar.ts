/* Calendar days and times are India time everywhere. India has no daylight saving, so the offset is fixed. */
const OFFSET = 330 * 60_000, DAY = 86_400_000;
/** "2026-01-05T10:30" as shown on a clock in India, which is also what a datetime-local input takes. */
export const toIndia = (t: string | Date) => new Date(new Date(t).getTime() + OFFSET).toISOString().slice(0, 16);
export const indiaDay = (t: string | Date) => toIndia(t).slice(0, 10);
/** The moment an Indian clock shows this. Null for anything that isn't a real date and time. */
export function fromIndia(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const t = Date.parse(`${local}:00Z`); return Number.isNaN(t) || new Date(t).toISOString().slice(0, 16) !== local ? null : new Date(t - OFFSET).toISOString();
}
export const isDay = (d: unknown): d is string => typeof d === "string" && fromIndia(`${d}T00:00`) !== null;
/** Whole weeks, Monday first, that cover a month given as "2026-01". */
export function monthDays(month: string): string[] {
  const first = Date.parse(`${month}-01T00:00:00Z`); const [y, m] = month.split("-").map(Number); const last = Date.UTC(y!, m!, 0);
  const days: string[] = []; for (let d = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY; d <= last || days.length % 7; d += DAY) days.push(new Date(d).toISOString().slice(0, 10));
  return days;
}
export const shiftMonth = (month: string, by: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7); };
const show = (o: Intl.DateTimeFormatOptions) => (day: string) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
export const monthName = (month: string) => show({ month: "long", year: "numeric" })(`${month}-01`);
export const dayName = show({ weekday: "long", day: "numeric", month: "long" });
export const clock = (t: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(t));
/** Ten in the morning on that day, or the next full hour if ten has passed. */
export const suggestTime = (day: string, now = new Date()) => { const t = `${day}T10:00`; return t > toIndia(now) ? t : `${toIndia(new Date(now.getTime() + 3_600_000)).slice(0, 13)}:00`; };
