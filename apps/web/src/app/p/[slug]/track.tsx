"use client";
import { useEffect } from "react";
/** Counts a view once per tab, and presses on call, chat and link buttons. It sends nothing about the visitor. */
export function Track({ slug, test, variant }: { slug: string; test?: string; variant?: string }) {
  useEffect(() => {
    // Only while two versions are compared: remembers which one this visitor saw, and nothing else.
    if (test && variant) document.cookie = `page-test=${test}.${variant}; path=${location.pathname}; max-age=2592000; samesite=lax`;
    const send = (kind: string) => { navigator.sendBeacon(`/p/${slug}/event?kind=${kind}${variant ? `&v=${variant}` : ""}`); }; const key = `seen:${slug}${test ?? ""}`;
    try { if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); send("view"); } } catch { send("view"); }
    const press = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest("[data-track]")) send("click"); };
    document.addEventListener("click", press); return () => document.removeEventListener("click", press);
  }, [slug, test, variant]);
  return null;
}
