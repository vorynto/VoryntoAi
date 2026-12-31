"use client";
import { useEffect, useRef, useState } from "react";
/** Reads the assistant's words with the device's own voice. Nothing is recorded or sent anywhere. */
export function ReadAloud({ line, text, lang, language }: { line: number; text: string; lang: string; language: string }) {
  const [on, setOn] = useState(false), [note, setNote] = useState(""); const said = useRef(0);
  useEffect(() => {
    if (!on || said.current === line) return; const synth = window.speechSynthesis, short = lang.slice(0, 2);
    const speak = () => { if (said.current === line) return; const voices = synth.getVoices(), v = voices.find((x) => x.lang.replace("_", "-") === lang) ?? voices.find((x) => x.lang.startsWith(short)); if (!v) return setNote(voices.length ? `This device has no ${language} voice.` : "This device has no voices to read with."); said.current = line; setNote(""); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; synth.cancel(); synth.speak(u); };
    // Some browsers load their voices a moment later.
    if (synth.getVoices().length) speak(); const t = setTimeout(speak, 600); return () => clearTimeout(t);
  }, [on, line, text, lang, language]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  return <div><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={on} onChange={(e) => { if (!("speechSynthesis" in window)) return setNote("This browser can’t read aloud."); setOn(e.target.checked); if (!e.target.checked) { window.speechSynthesis.cancel(); said.current = 0; setNote(""); } }} />Read aloud</label>{note && <p role="status" className="mt-1 text-sm text-muted">{note}</p>}</div>;
}
