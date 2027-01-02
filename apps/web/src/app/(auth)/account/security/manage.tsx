"use client";
import { useState, useTransition } from "react";
import { Badge, Button, Notice, TextField } from "@/components/ui";
import { finishStep, newCodes, startStep, stopStep, type Setup } from "../../second-step/actions";
type Mode = "setup" | "codes" | "stop";
/** One component for every state, so the recovery codes stay on screen when the page behind them refreshes. */
export function Manage({ on }: { on: boolean }) {
  const [setup, setSetup] = useState<Setup>(), [codes, setCodes] = useState<string[]>(), [mode, setMode] = useState<Mode>(), [error, setError] = useState<string>(), [said, setSaid] = useState<string>(), [busy, start] = useTransition();
  const go = (fn: () => Promise<void>) => { setError(undefined); setSaid(undefined); start(fn); };
  const send = (d: FormData) => go(async () => {
    const code = String(d.get("code")); const r = mode === "stop" ? await stopStep(code) : mode === "codes" ? await newCodes(code) : await finishStep(setup!.factor, code);
    if ("error" in r) return setError(r.error); setMode(undefined); setSetup(undefined); if ("codes" in r) setCodes(r.codes); else { setCodes(undefined); setSaid("The second step is off."); }
  });
  const box = (label: string, variant?: "danger") => <form action={send} className="mt-4 space-y-4"><TextField key={mode} label="6-digit code from your app" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={9} /><div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy} variant={variant}>{busy ? "Checking…" : label}</Button><Button variant="ghost" onClick={() => { setMode(undefined); setSetup(undefined); setError(undefined); }}>Cancel</Button></div></form>;
  return (
    <section className="mt-6" aria-label="Second sign-in step"><div className="flex items-center gap-3"><h2 className="text-lg">Second step</h2><Badge tone={on || codes ? "good" : "neutral"}>{on || codes ? "On" : "Off"}</Badge></div>
      {codes ? <div className="mt-4"><Notice title="Save these recovery codes now">Each one works once if you lose your phone. We can’t show them again.</Notice><ul aria-label="Recovery codes" className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm">{codes.map((c) => <li key={c} className="rounded-md border px-3 py-2">{c}</li>)}</ul>
          <div className="mt-4 flex flex-wrap gap-3"><Button variant="secondary" onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => setSaid("Copied."), () => setError("Your browser blocked copying. Write them down."))}>Copy all</Button><Button onClick={() => { setCodes(undefined); setSaid(undefined); }}>I’ve saved them</Button></div></div>
        : mode === "setup" && setup ? <div className="mt-4"><ol className="list-decimal space-y-2 pl-5 text-sm"><li>Open an authenticator app, such as Google Authenticator or Microsoft Authenticator.</li><li>Scan this picture, or type the key by hand.</li><li>Type the code the app shows.</li></ol>
            {/* eslint-disable-next-line @next/next/no-img-element -- a picture made for this one visit */}
            <img src={setup.qr} alt="QR code for your authenticator app" width={200} height={200} className="mt-4 rounded-lg border bg-white p-2" /><p className="mt-3 text-sm text-muted">Key: <code className="font-mono break-all text-ink">{setup.secret}</code></p>{box("Turn on")}</div>
        : mode === "codes" ? <><p className="mt-3 text-sm text-muted">New codes replace the old ones.</p>{box("Make new codes")}</> : mode === "stop" ? <><p className="mt-3 text-sm text-muted">Anyone with your password will be able to sign in.</p>{box("Turn off", "danger")}</>
        : <div className="mt-4 flex flex-wrap gap-3">{on ? <><Button variant="secondary" onClick={() => setMode("codes")}>New recovery codes</Button><Button variant="ghost" onClick={() => setMode("stop")}>Turn off</Button></> : <Button disabled={busy} onClick={() => go(async () => { const r = await startStep(); if ("error" in r) return setError(r.error); setSetup(r); setMode("setup"); })}>{busy ? "Working…" : "Set it up"}</Button>}</div>}
      <div role="status" className="mt-4 empty:hidden">{error ? <Notice tone="danger">{error}</Notice> : said ? <Notice>{said}</Notice> : null}</div></section>
  );
}
