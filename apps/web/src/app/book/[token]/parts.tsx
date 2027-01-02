import Link from "next/link";
import type { ReactNode } from "react";
import { clock, dayName } from "@/lib/calendar";
import type { BookingPage } from "./data";
/** The frame around a company's own public page. It carries their brand, not ours. */
export const Frame = ({ brand, color, title, children }: { brand: string; color: string | null; title: string; children: ReactNode }) => (
  <main className="mx-auto w-full max-w-lg px-5 py-10 sm:py-16"><div className="mb-6 h-1.5 w-16 rounded-full bg-brand" style={/^#[0-9a-f]{6}$/i.test(color ?? "") ? { background: color! } : undefined} /><p className="font-semibold break-words">{brand}</p><h1 className="mt-2 text-3xl break-words">{title}</h1>{children}</main>
);
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** A week of free times to choose from, inside a form. */
export function Times({ g, link }: { g: BookingPage; link: (from: string) => string }) {
  const from = g.from!, back = shift(from, -7) < g.today ? g.today : shift(from, -7), on = shift(from, 7); const go = "text-sm font-semibold text-link";
  return (
    <div className="space-y-5">
      {g.days.length ? g.days.map((d) => <fieldset key={d.day}><legend className="text-sm font-semibold">{dayName(d.day)}</legend><div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">{d.times.map((t) => <label key={t} className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-sm tabular-nums has-checked:border-brand has-checked:bg-tint has-checked:font-semibold has-checked:text-link has-focus-visible:outline-2 has-focus-visible:outline-offset-2"><input type="radio" name="time" value={t} required className="absolute inset-0 cursor-pointer opacity-0" />{clock(t)}</label>)}</div></fieldset>) : <p className="rounded-lg bg-sunken p-4 text-sm">No free times from {dayName(from)} to {dayName(shift(from, 6) > g.last ? g.last : shift(from, 6))}.</p>}
      <nav aria-label="Other days" className="flex justify-between gap-4">{from > g.today ? <Link href={link(back)} className={go}>Earlier days</Link> : <span />}{on <= g.last && <Link href={link(on)} className={go}>Later days</Link>}</nav>
      <p className="text-xs text-muted">Times are India time.</p>
    </div>
  );
}
