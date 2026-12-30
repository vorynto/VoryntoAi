"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SearchBox } from "./search-box";
import { cx } from "./ui";
export type NavItem = { href: string; label: string; locked?: boolean; count?: number };
export type NavGroup = { title?: string; items: NavItem[] };
export function Shell({ groups, brand, footer, search, children }: { groups: NavGroup[]; search?: string; brand: ReactNode; footer: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const all = groups.flatMap((g) => g.items);
  const current = all.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const nav = (
    <nav aria-label="Workspace" className="space-y-6">
      {groups.map((g, i) => <div key={i}>{g.title && <p className="mb-1.5 px-3 text-xs font-semibold text-muted">{g.title}</p>}<ul>{g.items.map((it) => (
        <li key={it.href}><Link href={it.href} aria-current={current === it.href ? "page" : undefined} className={cx("flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium", current === it.href ? "bg-tint text-link" : it.locked ? "text-muted hover:bg-sunken" : "hover:bg-sunken")}>{it.label}{it.count ? <span className="rounded-md bg-warn-tint px-1.5 text-xs font-semibold text-warn">{it.count}<span className="sr-only"> waiting</span></span> : null}{it.locked && <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" role="img" aria-label="Locked"><path d="M4 7V5a4 4 0 018 0v2h1v7H3V7zm2 0h4V5a2 2 0 00-4 0z" fill="currentColor" /></svg>}</Link></li>))}</ul></div>)}
    </nav>
  );
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_1fr] print:block">
      <aside className="hidden border-r bg-surface lg:block print:hidden"><div className="sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto p-4"><div className="px-3 pt-1">{brand}</div>{search && <SearchBox slug={search} pages={all} shortcut />}<div className="flex-1">{nav}</div>{footer}</div></aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-surface px-5 py-3 lg:hidden print:hidden">{brand}<div className="flex shrink-0 items-center gap-2">{search && <SearchBox slug={search} pages={all} />}<details key={path}><summary className="list-none rounded-lg border px-3 py-2 text-sm font-semibold">Menu</summary><div className="absolute inset-x-0 top-full max-h-[80dvh] space-y-6 overflow-y-auto border-b bg-surface p-4 shadow-xl">{nav}{footer}</div></details></div></header>
      <main className="min-w-0 px-5 py-8 sm:px-8 lg:px-10 print:p-0"><div className="mx-auto max-w-5xl has-[[data-wide]]:max-w-[90rem]">{children}</div></main>
    </div>
  );
}
