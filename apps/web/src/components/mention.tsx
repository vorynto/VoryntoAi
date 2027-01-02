"use client";
import { useRef, useState, type KeyboardEvent } from "react";
type Person = { id: string; name: string };
/** A comment box that offers teammates after an @. The names stay ordinary text, and the chosen people are sent beside it. */
export function MentionBox({ id, name, people, maxLength, rows = 3 }: { id: string; name: string; people: Person[]; maxLength: number; rows?: number }) {
  const box = useRef<HTMLTextAreaElement>(null); const [found, setFound] = useState<Person[]>([]), [at, setAt] = useState(0), [picked, setPicked] = useState<Person[]>([]);
  const typed = () => { const el = box.current!; return /(?:^|\s)@([^\n@]{0,40})$/.exec(el.value.slice(0, el.selectionStart)); };
  const look = () => { const m = typed(); const q = m?.[1]!.toLowerCase(); setAt(0); setFound(q === undefined ? [] : people.filter((p) => ` ${p.name.toLowerCase()}`.includes(` ${q}`)).slice(0, 6)); };
  const pick = (p: Person) => {
    const el = box.current!, m = typed(); if (!m) return; const end = el.selectionStart, start = end - m[1]!.length; el.setRangeText(`${p.name} `, start, end, "end");
    if (maxLength && el.value.length > maxLength) el.value = el.value.slice(0, maxLength); setPicked((l) => (l.some((x) => x.id === p.id) ? l : [...l, p])); setFound([]); el.focus();
  };
  const keys = (e: KeyboardEvent) => {
    if (!found.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(found[at]!); } else if (e.key === "Escape") { e.preventDefault(); setFound([]); }
  };
  return (
    <div className="relative">
      <textarea ref={box} id={id} name={name} rows={rows} maxLength={maxLength} className="field" aria-describedby={`${id}-hint`} aria-autocomplete="list" aria-expanded={found.length > 0} aria-controls={`${id}-people`} aria-activedescendant={found.length ? `${id}-person-${at}` : undefined} role="combobox" onInput={look} onKeyDown={keys} onBlur={() => setFound([])} />
      {picked.map((p) => <input key={p.id} type="hidden" name="mention" value={`${p.id} ${p.name}`} />)}
      <ul id={`${id}-people`} role="listbox" aria-label="Teammates" hidden={!found.length} className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-surface py-1 text-sm shadow-lg">{found.map((p, i) => <li key={p.id} id={`${id}-person-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); pick(p); }} className={`cursor-pointer truncate px-3 py-2.5 ${i === at ? "bg-sunken font-semibold" : ""}`}>{p.name}</li>)}</ul>
    </div>
  );
}
