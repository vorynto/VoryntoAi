"use client";
import { Icon } from "./icon";
export function ThemeToggle() {
  const flip = () => { const t = document.documentElement.dataset.theme === "light" ? "dark" : "light"; document.documentElement.dataset.theme = t; try { localStorage.setItem("vorynto-theme", t); } catch { /* private windows may refuse. The choice then lasts for this page */ } };
  return <button type="button" onClick={flip} aria-label="Switch between light and dark" title="Light or dark" className="grid size-10 shrink-0 place-items-center rounded-[9px] border bg-surface transition hover:-translate-y-px hover:border-brand"><Icon name="theme" className="size-[18px]" /></button>;
}
