"use client";
import { useEffect, useState } from "react";
import { cx } from "../ui";

/** An illustration of how a goal becomes a plan. The numbers on it are the visitor's own goal, not results. */
const lanes = [
  { agent: "Strategist", tasks: ["Split the budget by channel", "Set weekly targets"], at: [1, 2] },
  { agent: "Designer", tasks: ["6 posters, 3 layouts each", "Resize for stories"], at: [2, 4] },
  { agent: "Meta Ads", tasks: ["Write 2 ads", "Ask to spend ₹1,500 a day"], at: [3, 6], hold: 1 },
  { agent: "Lead manager", tasks: ["Assign enquiries to Priya", "Follow up after a day"], at: [4, 5] },
];
export function PlanRun() {
  const [step, setStep] = useState(6);
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    const start = setTimeout(() => setStep(0), 0);
    const t = setInterval(() => { n += 1; setStep(n); if (n >= 6) clearInterval(t); }, 650);
    return () => { clearTimeout(start); clearInterval(t); };
  }, []);
  return (
    <figure className="overflow-hidden rounded-3xl border bg-surface shadow-[var(--shadow)]">
      <div className="px-5 pt-5 sm:px-7 sm:pt-7">
        <p className="text-sm text-muted">Goal</p>
        <p className="mt-1 text-lg leading-snug font-semibold text-balance sm:text-xl">Get 80 site-visit enquiries for Lakeview this month. Spend up to ₹45,000.</p>
      </div>
      <div className="mt-5 border-t border-line">
        {lanes.map((l) => (
          <div key={l.agent} className="grid grid-cols-[6.5rem_1fr] border-b border-line sm:grid-cols-[8rem_1fr]">
            <div className="border-r border-line px-4 py-3 text-sm font-semibold sm:px-7">{l.agent}</div>
            <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row">
              {l.tasks.map((t, i) => {
                const shown = step >= l.at[i]!; const hold = l.hold === i; const done = hold ? approved : shown;
                return (
                  <div key={t} className={cx("flex-1 rounded-md px-3 py-2 text-sm leading-snug transition duration-500", shown ? "opacity-100" : "opacity-40", hold && !approved ? "bg-warn-tint text-warn" : "border bg-bg")}>
                    {t}<span className={cx("mt-0.5 block text-xs", hold && !approved ? "font-semibold" : "text-muted")}>{hold && !approved ? "Waiting for you" : done ? (hold ? "Approved by you" : "Ready") : "Queued"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7">
        <p className="text-sm text-muted" aria-live="polite">{approved ? "Approved. Daily spend is capped at ₹1,500." : "Nothing is spent until you approve."}</p>
        <button type="button" onClick={() => setApproved(!approved)} className="rounded-[9px] bg-action px-3.5 py-2 text-sm font-semibold text-on-action">{approved ? "Undo" : "Approve campaign"}</button>
      </div>
      <figcaption className="bg-sunken px-5 py-2.5 text-xs text-muted sm:px-7">Illustration of a planned workflow, with an example company.</figcaption>
    </figure>
  );
}
