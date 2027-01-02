"use client";
import { useEffect, useRef, useState } from "react";
import { solve } from "@/lib/human-puzzle";
/** Put it inside a public form. It starts when someone begins to fill in the form, and holds the form back for a moment if it isn't ready. */
export function HumanCheck() {
  const field = useRef<HTMLInputElement>(null); const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const input = field.current!, form = input.form; if (!form) return;
    let gone = false, job: Promise<void> | null = null, made = 0;
    const start = () => (job ??= (async () => {
      try { const r = await fetch("/api/human", { cache: "no-store" }); const answer = await solve(((await r.json()) as { challenge: string }).challenge, () => gone); if (!gone) { input.value = answer; made = Date.now(); } } catch { job = null; }
    })());
    const again = () => { job = null; made = 0; input.value = ""; return start(); };
    const begin = () => void start();
    const send = (e: SubmitEvent) => {
      if (made && Date.now() - made < 12 * 60_000) { setTimeout(() => { if (!gone) void again(); }, 0); return; } // an answer works once
      if (form.dataset.checked) { delete form.dataset.checked; return; } // no answer could be made: the server explains
      e.preventDefault(); e.stopPropagation(); if (form.dataset.checking) return; form.dataset.checking = "1"; setWaiting(true); const by = e.submitter;
      void (made ? again() : start()).then(() => { delete form.dataset.checking; if (gone) return; setWaiting(false); if (!made) form.dataset.checked = "1"; form.requestSubmit(by instanceof HTMLElement && form.contains(by) ? by : undefined); });
    };
    form.addEventListener("focusin", begin); form.addEventListener("submit", send);
    return () => { gone = true; form.removeEventListener("focusin", begin); form.removeEventListener("submit", send); };
  }, []);
  return <><input ref={field} type="hidden" name="human" /><p role="status" className="text-sm text-muted empty:hidden">{waiting ? "Checking that you’re a person. This takes a moment." : ""}</p></>;
}
