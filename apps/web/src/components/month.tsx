import Link from "next/link";
import { ButtonLink, cx, type Tone } from "./ui";
import { dayName, indiaDay, monthDays, monthName, shiftMonth } from "@/lib/calendar";
export type MonthItem = { key: string; href: string; lead?: string; text: string; tone: Tone; note?: string };
const chip: Record<Tone, string> = { good: "bg-tint text-link", warn: "bg-warn-tint text-warn", danger: "bg-danger-tint text-danger", neutral: "bg-sunken text-ink" };
const Item = ({ i }: { i: MonthItem }) => <Link href={i.href} className={cx("block rounded-md px-2 py-1 text-xs hover:underline", chip[i.tone])}>{i.lead && <><span className="tabular-nums">{i.lead}</span> </>}<span className="font-semibold break-words">{i.text}</span>{i.note && <span className="sr-only">, {i.note}</span>}</Link>;
const MOST = 5;
/** A month as a grid, or as a list of its busy days on a phone. */
export function Month({ month, today, days: by, label, empty, link, add }: { month: string; today: string; days: Map<string, MonthItem[]>; label: string; empty: string; link: (month?: string) => string; add?: { href: (day: string) => string; label: string } }) {
  const days = monthDays(month), busy = days.filter((d) => d.startsWith(month) && by.has(d));
  const list = (d: string, gap: string) => { const all = by.get(d)!; return <><ul className={gap}>{all.slice(0, MOST).map((i) => <li key={i.key}><Item i={i} /></li>)}</ul>{all.length > MOST && <details className="mt-1"><summary className="cursor-pointer px-2 text-xs text-muted">{all.length - MOST} more</summary><ul className={cx("mt-1", gap)}>{all.slice(MOST).map((i) => <li key={i.key}><Item i={i} /></li>)}</ul></details>}</>; };
  return (
    <section aria-label={label} className="overflow-hidden rounded-xl border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4"><h2 className="text-lg">{monthName(month)}</h2><div className="flex gap-2"><ButtonLink variant="secondary" size="sm" href={link(shiftMonth(month, -1))} aria-label="Previous month">Previous</ButtonLink>{month !== indiaDay(new Date()).slice(0, 7) && <ButtonLink variant="secondary" size="sm" href={link()}>Today</ButtonLink>}<ButtonLink variant="secondary" size="sm" href={link(shiftMonth(month, 1))} aria-label="Next month">Next</ButtonLink></div></div>
      <div className="hidden md:block">
        <div aria-hidden="true" className="grid grid-cols-7 border-t bg-sunken text-xs font-semibold text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="px-2 py-1.5">{d}</span>)}</div>
        <ol className="grid grid-cols-7">{days.map((d) => <li key={d} aria-label={dayName(d)} className={cx("group min-h-28 min-w-0 border-t p-1.5 not-[:nth-child(7n+1)]:border-l", !d.startsWith(month) && "bg-bg")}>
          <div className="mb-1 flex items-center justify-between"><span className={cx("grid min-w-6 place-items-center rounded-md px-1 text-xs tabular-nums", d === today ? "bg-action font-bold text-on-action" : "text-muted")}>{Number(d.slice(8))}</span>{add && d >= today && <Link href={add.href(d)} aria-label={`${add.label} on ${dayName(d)}`} className="rounded px-1.5 text-sm font-bold text-muted opacity-0 group-hover:opacity-100 hover:text-link focus-visible:opacity-100">+</Link>}</div>
          {by.has(d) && list(d, "space-y-1")}</li>)}</ol>
      </div>
      <div className="border-t p-4 md:hidden">{busy.length ? <ol className="space-y-4">{busy.map((d) => <li key={d}><p className={cx("mb-1.5 text-sm font-semibold", d === today && "text-link")}>{dayName(d)}{d === today && " (today)"}</p>{list(d, "space-y-1.5")}</li>)}</ol> : <p className="text-sm text-muted">{empty}</p>}</div>
    </section>
  );
}
