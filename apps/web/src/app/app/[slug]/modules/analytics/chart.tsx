import { cx } from "@/components/ui";
import { number } from "@/lib/format";
import { axisTop, type buckets } from "@/lib/report";
const short = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
export const span = (b: { from: string; to: string }) => (b.from === b.to ? short(b.from) : `${short(b.from)} to ${short(b.to)}`);
/** New leads over time. One series, so the panel's title names it. The numbers are also in a table below. */
export function LeadChart({ data }: { data: ReturnType<typeof buckets> }) {
  const top = axisTop(Math.max(...data.map((b) => b.leads))); const marks = [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];
  return (
    <div aria-hidden="true" className="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-muted tabular-nums">
      <div className="flex h-44 flex-col justify-between text-right leading-none"><span>{number(top)}</span><span>{number(top / 2)}</span><span>0</span></div>
      <div className="relative h-44"><div className="absolute inset-0 flex flex-col justify-between"><i className="border-t" /><i className="border-t" /><i className="border-t border-muted" /></div>
        <div className="absolute inset-0 flex items-end">{data.map((b, i) => (
          <div key={b.from} className="group relative flex h-full flex-1 items-end justify-center px-px hover:bg-sunken/60"><div className="w-full max-w-6 rounded-t-[4px] bg-link print:[print-color-adjust:exact]" style={{ height: `${(b.leads / top) * 100}%` }} />
            <div className={cx("pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-lg border bg-surface px-3 py-2 whitespace-nowrap shadow-lg group-hover:block", i < data.length / 2 ? "left-0" : "right-0")}><b className="block text-sm text-ink">{number(b.leads)} {b.leads === 1 ? "lead" : "leads"}</b>{span(b)}</div></div>))}</div></div>
      <span /><div className="mt-2 flex justify-between">{marks.map((i) => <span key={i}>{short(data[i]!.from)}</span>)}</div>
    </div>
  );
}
