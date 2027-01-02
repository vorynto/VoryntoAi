"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cx } from "./ui";
import { pagesFor, type Group } from "@/lib/search";
type State = { q: string; groups: Group[]; failed?: boolean };
/** Search across the workspace. Opens from its button or with Ctrl+K. */
export function SearchBox({ slug, pages, shortcut }: { slug: string; pages: { href: string; label: string }[]; shortcut?: boolean }) {
  const router = useRouter(); const box = useRef<HTMLDialogElement>(null); const list = useRef<HTMLDivElement>(null); const [q, setQ] = useState(""); const [found, setFound] = useState<State>({ q: "", groups: [] }); const [at, setAt] = useState(0); const term = q.trim();
  useEffect(() => {
    if (!shortcut) return; const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (!box.current?.open) box.current?.showModal(); } };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [shortcut]);
  useEffect(() => {
    if (term.length < 2) return; const stop = new AbortController();
    const t = setTimeout(async () => { try { const r = await fetch(`/api/search?${new URLSearchParams({ slug, q: term })}`, { signal: stop.signal }); const d = (await r.json()) as { groups: Group[] }; setFound({ q: term, groups: r.ok ? d.groups : [], failed: !r.ok }); setAt(0); } catch { if (!stop.signal.aborted) setFound({ q: term, groups: [], failed: true }); } }, 200);
    return () => { clearTimeout(t); stop.abort(); };
  }, [term, slug]);
  const menu = pagesFor(term, pages); const groups = [...(menu.length ? [{ label: "Pages", hits: menu }] : []), ...(term.length >= 2 ? found.groups : [])]; const hits = groups.flatMap((g) => g.hits); const waiting = term.length >= 2 && found.q !== term; const now = Math.min(at, Math.max(0, hits.length - 1));
  const go = (href: string) => { box.current?.close(); router.push(href); }; const show = (n: number) => { setAt(n); list.current?.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ block: "nearest" }); };
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} aria-keyshortcuts={shortcut ? "Control+K" : undefined} className="flex w-full items-center gap-2 rounded-[9px] border bg-bg px-3 py-2.5 text-sm text-muted hover:border-brand">
        <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>Search{shortcut && <kbd className="ml-auto text-xs max-sm:hidden">Ctrl K</kbd>}</button>
      <dialog ref={box} aria-label="Search this workspace" onClose={() => { setQ(""); setFound({ q: "", groups: [] }); setAt(0); }} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="mx-auto mt-[10dvh] w-[min(40rem,calc(100vw-2rem))] rounded-xl border bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40">
        <div className="flex items-center gap-2 border-b p-3"><input autoFocus type="text" role="combobox" aria-label="Search" aria-expanded={hits.length > 0} aria-controls={`found-${shortcut ? "side" : "top"}`} aria-activedescendant={hits.length ? `hit-${shortcut ? "s" : "t"}-${now}` : undefined} autoComplete="off" maxLength={80} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} placeholder="A name, phone number or page" className="field"
          onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (hits.length) show((now + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); } else if (e.key === "Enter" && !waiting && hits[now]) { e.preventDefault(); go(hits[now].href); } }} /><button type="button" onClick={() => box.current?.close()} className="rounded-lg px-3 py-2 text-sm font-semibold text-link hover:bg-tint">Close</button></div>
        <div ref={list} id={`found-${shortcut ? "side" : "top"}`} role="listbox" aria-label="Results" className="max-h-[60dvh] overflow-y-auto p-2">
          {groups.map((g) => <div key={g.label} role="group" aria-label={g.label} className="mb-2"><p aria-hidden="true" className="px-3 py-1.5 text-xs font-semibold text-muted">{g.label}</p>{g.hits.map((h) => { const n = hits.indexOf(h); return (
            <a key={h.key} id={`hit-${shortcut ? "s" : "t"}-${n}`} data-n={n} role="option" aria-selected={n === now} tabIndex={-1} href={h.href} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(h.href); }} onMouseMove={() => setAt(n)} className={cx("block rounded-lg px-3 py-2 text-sm", n === now && "bg-tint")}><span className="block font-medium break-words">{h.title}</span>{h.detail && <span className="block truncate text-muted">{h.detail}</span>}</a>); })}</div>)}
          {!hits.length && !waiting && <p className="px-3 py-6 text-center text-sm text-muted">{found.failed && term.length >= 2 ? "Search isn’t working at the moment. Try again shortly." : term.length < 2 ? "Type two or more letters to search leads, tasks, posts, files and pages." : `Nothing found for “${term}”.`}</p>}
        </div><p role="status" className="sr-only">{term.length >= 2 && !waiting ? `${hits.length} results` : ""}</p>
      </dialog></>
  );
}
