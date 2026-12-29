"use client";
import { useEffect } from "react";
/** Counts a view once per tab, and presses on call, chat and link buttons. It sends nothing about the visitor. */
export function Track({ slug }: { slug: string }) {
  useEffect(() => {
    const send = (kind: string) => { navigator.sendBeacon(`/p/${slug}/event?kind=${kind}`); }; const key = `seen:${slug}`;
    try { if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); send("view"); } } catch { send("view"); }
    const press = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest("[data-track]")) send("click"); };
    document.addEventListener("click", press); return () => document.removeEventListener("click", press);
  }, [slug]);
  return null;
}
