"use client";
/* eslint-disable @next/next/no-img-element -- a private picture, shown only to people in the workspace */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { SearchBox } from "./search-box";
import { ThemeToggle } from "./theme";
import { cx, Logo } from "./ui";
export type NavItem = { href: string; label: string; icon: IconName; locked?: boolean; count?: number };
export type NavGroup = { title?: string; items: NavItem[] };
type Props = { product: string; /** A company’s own branding, in place of ours. */ look?: { name: string; style: CSSProperties; logo?: string } | null; home: string; who: { name: string; note: string; href?: string }; groups: NavGroup[]; search?: string; alerts?: { href: string; count: number }; person: string; menu: ReactNode; children: ReactNode };
/** The frame around every signed-in page: the side menu, and the bar with search, theme, alerts and the person. */
export function Shell({ product, look, home, who, groups, search, alerts, person, menu, children }: Props) {
  const path = usePathname(), all = groups.flatMap((g) => g.items), [openAt, setOpenAt] = useState<string>(), open = openAt === path; // another page closes the menu
  const current = all.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const card = <><span className="avatar" aria-hidden="true">{who.name.charAt(0).toUpperCase()}</span><span className="min-w-0"><span className="block truncate text-sm font-bold">{who.name}</span><span className="block truncate text-xs text-muted">{who.note}</span></span></>;
  return (
    <div className={cx("md:grid md:min-h-dvh md:grid-cols-[215px_1fr] lg:grid-cols-[244px_1fr] print:block", look && "own-brand")} style={look?.style}>
      {open && <button type="button" aria-label="Close menu" onClick={() => setOpenAt(undefined)} className="fixed inset-0 z-30 bg-black/50 md:hidden" />}
      <aside id="side" className={cx("h-dvh overflow-y-auto border-r bg-surface px-3.5 py-[21px] [scrollbar-width:thin] max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[255px] md:sticky md:top-0 md:block print:hidden", !open && "max-md:hidden")}>
        <Link href={home} className="mx-[7px] mb-[22px] block">{look ? look.logo ? <span className="inline-block rounded-lg bg-white p-2"><img src={look.logo} alt={look.name} className="h-9 max-w-44 object-contain" /></span> : <span className="block text-lg leading-snug font-extrabold break-words">{look.name}</span> : <Logo name={product} />}</Link>
        {who.href ? <Link href={who.href} title="Switch workspace" className="mx-[3px] mb-5 flex items-center gap-2.5 rounded-[10px] border p-[11px] hover:border-brand">{card}</Link> : <div className="mx-[3px] mb-5 flex items-center gap-2.5 rounded-[10px] border p-[11px]">{card}</div>}
        <nav aria-label="Workspace">
          {groups.map((g, i) => <div key={i}>{g.title && <p className="mx-2.5 mt-[19px] mb-1.5 text-[11px] tracking-[0.12em] text-muted uppercase">{g.title}</p>}<ul>{g.items.map((it) => (
            <li key={it.href}><Link href={it.href} aria-current={current === it.href ? "page" : undefined} className={cx("my-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] hover:bg-tint hover:text-link", current === it.href ? "bg-tint text-link" : "text-muted")}><Icon name={it.icon} className="size-[18px]" /><span className="min-w-0 flex-1">{it.label}</span>{it.count ? <span className="rounded-full bg-warn-tint px-2 text-xs font-semibold text-warn">{it.count}<span className="sr-only"> waiting</span></span> : null}{it.locked && <span><Icon name="lock" className="size-3.5" /><span className="sr-only">Locked</span></span>}</Link></li>))}</ul></div>)}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-surface px-3 py-2.5 md:gap-3 md:px-[26px] md:py-[15px] print:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2"><button type="button" aria-label="Menu" aria-expanded={open} aria-controls="side" onClick={() => setOpenAt(open ? undefined : path)} className="grid size-10 shrink-0 place-items-center rounded-[9px] border md:hidden"><Icon name="menu" /></button>{search && <div className="min-w-0 flex-1 md:max-w-[340px]"><SearchBox slug={search} pages={all} shortcut /></div>}</div>
          <div className="flex shrink-0 items-center gap-1.5 md:gap-5"><ThemeToggle />
            {alerts && <Link href={alerts.href} className="relative grid h-10 place-items-center rounded-[9px] border px-3 text-[13px] font-semibold hover:border-brand">Alerts{alerts.count > 0 && <span className="absolute -top-2 -right-2 rounded-full bg-action px-1.5 text-[11px] leading-[18px] font-bold text-on-action">{alerts.count > 99 ? "99+" : alerts.count}<span className="sr-only"> unread</span></span>}</Link>}
            <details key={path} className="relative"><summary aria-label="Your account" className="avatar size-10! list-none border">{person.charAt(0).toUpperCase()}</summary><div className="absolute right-0 mt-2 grid w-60 gap-1 rounded-[15px] border bg-surface p-3 text-sm shadow-[var(--shadow)]">{menu}</div></details></div>
        </header>
        <main className="min-w-0 px-3 pt-[18px] pb-10 md:p-[22px] lg:px-[30px] lg:pt-7 lg:pb-15 print:p-0"><div className="mx-auto max-w-[1600px]">{children}</div></main>
      </div>
    </div>
  );
}
export const MenuLink = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="rounded-lg px-2.5 py-2 font-semibold hover:bg-tint hover:text-link">{children}</Link>;
