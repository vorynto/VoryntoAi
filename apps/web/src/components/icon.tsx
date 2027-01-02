import type { ReactNode } from "react";
import { cx } from "./ui";
/** The symbols in the design, drawn. As characters they turn into emoji or empty boxes on some phones. */
const box = <rect x="4" y="5" width="16" height="14" rx="1.5" />, star = "M12 3c.9 5.2 3.8 8.1 9 9-5.2.9-8.1 3.8-9 9-.9-5.2-3.8-8.1-9-9 5.2-.9 8.1-3.8 9-9z";
const solid = { fill: "currentColor", stroke: "none" } as const;
const icons = {
  creative: <path d={star} {...solid} />, video: <path d="M7 4.5v15l12.5-7.5z" {...solid} />,
  social: <><path d="M12 3l9 9-9 9-9-9z" /><path d="M12 8l4 4-4 4-4-4z" {...solid} /></>,
  meta: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /></>,
  google: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" {...solid} /></>,
  seo: <><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></>,
  crm: <><circle cx="12" cy="7.5" r="3.6" /><circle cx="7.4" cy="13.6" r="3.6" /><circle cx="16.6" cy="13.6" r="3.6" /><path d="M12 12v8m-2.5 0h5" /></>,
  whatsapp: <><path d="M4 9.5C4 6.5 7.5 5 12 5s8 1.500 8 4.500c0 1-.7 1.500-1.500 1.500h-1.800c-.8 0-1.300-.5-1.300-1.200C15.400 9 14 8.700 12 8.700s-3.400.3-3.400 1.100c0 .7-.5 1.200-1.300 1.200H5.500C4.700 11 4 10.500 4 9.500z" /><path d="M8.500 11.500L6 19h12l-2.500-7.500" /><circle cx="12" cy="14.800" r="1.800" /></>,
  calling: <><path d="M9 17V5.500l10-2V15M9 8.500l10-2" /><circle cx="6.800" cy="17.200" r="2.200" {...solid} /><circle cx="16.800" cy="15.200" r="2.200" {...solid} /></>,
  email: <><rect x="3.500" y="5.500" width="17" height="13" rx="1.500" /><path d="M4 7l8 6 8-6" /></>,
  automation: <path d="M3.500 6.500H9l6 11h5.500M14 6.500h6.500" />,
  analytics: <>{box}<path d="M8 5v14M12 5v14M16 5v14" /></>, landing: <>{box}<path d="M4 9h16M4 12h16M4 15h16" /></>,
  command: <path d={star} />, media: <>{box}<path d="M4 12l7 7M4 6.500L16.500 19M9 5l11 11M14.500 5L20 10.500" /></>,
  calendar: <>{box}<path d="M8 5v14M12 5v14M16 5v14M4 9.700h16M4 14.300h16" /></>,
  tasks: <path d="M4 7h7M13 7h7M4 12h7M13 12h7M4 17h7M13 17h7" />, integrations: <><rect x="3.500" y="8.500" width="10" height="7" rx="3.500" /><rect x="10.500" y="8.500" width="10" height="7" rx="3.500" /></>,
  billing: <>{box}<rect x="8" y="9" width="8" height="6" {...solid} /></>, plus: <path d="M12 5v14M5 12h14" />,
  support: <><path d="M8.500 9a3.500 3.500 0 117 0c0 2.300-3.500 2.700-3.500 5.500" /><circle cx="12" cy="18.500" r="1" {...solid} /></>,
  settings: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="6.500" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100" /></>,
  check: <path d="M5 12.500l4.500 4.500L19 7" />, rupee: <path d="M7 5h10M7 9h10M7 5h3.500a4 4 0 010 8H7l7 7" />, home: <path d="M4 11l8-7 8 7M6.500 9.500V20h11V9.500" />,
  theme: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 010 16z" {...solid} /></>, menu: <path d="M4 7h16M4 12h16M4 17h16" />, lock: <><rect x="6" y="11" width="12" height="9" rx="1.500" /><path d="M8.500 11V8a3.500 3.500 0 017 0v3" /></>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof icons;
export const Icon = ({ name, className }: { name: IconName; className?: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={cx("size-5 shrink-0", className)}>{icons[name]}</svg>;
export const TileIcon = ({ name }: { name: IconName }) => <span className="tile-icon"><Icon name={name} /></span>;
