"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
/** One form shown a part at a time. Every field stays in the page, so nothing typed is lost between steps. */
export function Steps({ steps, save, later }: { steps: { title: string; body: ReactNode }[]; save: ReactNode; later: ReactNode }) {
  const [n, setN] = useState(0), box = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), moved = useRef(false), last = n === steps.length - 1;
  useEffect(() => { if (moved.current) title.current?.focus(); }, [n]);
  const go = (to: number) => { moved.current = true; setN(to); };
  const next = () => { for (const el of box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[data-step="${n}"] :is(input, textarea)`) ?? []) if (!el.reportValidity()) return; go(n + 1); };
  return (
    <div ref={box} onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement && !last) { e.preventDefault(); next(); } }}>
      <div className="mb-6 flex gap-2" aria-hidden="true">{steps.map((s, i) => <span key={s.title} className={`h-1.5 flex-1 rounded-full ${i <= n ? "bg-brand" : "bg-sunken"}`} />)}</div>
      <p className="eyebrow">Onboarding, {n + 1} of {steps.length}</p><h1 ref={title} tabIndex={-1} className="text-[27px] outline-none md:text-[36px]">{steps[n]!.title}</h1>
      <p className="mt-2 mb-6 text-muted">This is what every AI agent reads before it writes for you.</p>
      {steps.map((s, i) => <div key={s.title} data-step={i} hidden={i !== n}>{s.body}</div>)}
      <div className="mt-6 flex flex-wrap items-center gap-4">{n > 0 && <Button variant="secondary" onClick={() => go(n - 1)}>Back</Button>}{last ? save : <Button onClick={next}>Next</Button>}{later}</div>
    </div>
  );
}
