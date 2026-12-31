import type { StepKind } from "@vorynto/poster/plan";
/* Words the Command Center shows. What a person may do is decided by the database. */
export const FACT_KINDS = { product: "Product", service: "Service", price: "Price or offer", question: "Common question", policy: "Policy", other: "Other" } as const;
export type FactKind = keyof typeof FACT_KINDS;
/** After six months without anyone looking, a fact is marked for checking. */
export const isStale = (checked: string, now = Date.now()) => now - Date.parse(checked) > 183 * 86_400_000;
/** Who does each step once it's approved. */
export const DOES: Record<StepKind, string> = { poster: "Graphic Designer (AI)", post: "Social Media Manager (AI)", task: "your team", calendar: "your team", site_check: "SEO Specialist (AI)" };
export const COMMAND_STATUS: Record<string, [string, "good" | "warn" | "danger" | "neutral"]> = { planning: ["Planning", "neutral"], ready: ["Waiting for you", "warn"], done: ["Done", "good"], failed: ["Didn’t finish", "danger"], cancelled: ["Cancelled", "neutral"] };

type Place = { what: string; module?: string; tip?: string };
/** What was asked for that a plan can't hold, and which module it belongs to. */
const PLACES: Record<string, Place> = {
  poster: { what: "Making posters", module: "poster_design" }, post: { what: "Writing posts", module: "social" }, site_check: { what: "Checking your website", module: "seo" }, task: { what: "Adding tasks" }, calendar: { what: "Adding to the calendar" },
  ads: { what: "Planning advertising", module: "meta_ads" }, video: { what: "Making videos", module: "video_studio", tip: "You can plan a poster instead." },
  whatsapp: { what: "Sending WhatsApp messages", module: "whatsapp", tip: "You can plan a post for WhatsApp status instead." }, voice: { what: "Making calls", module: "voice", tip: "You can plan a task for someone to call." }, email: { what: "Sending marketing emails", module: "email" },
  landing_page: { what: "Building a landing page", module: "landing_pages" }, leads: { what: "Working on your leads", module: "crm" }, report: { what: "Reading your results", module: "analytics" },
};
type Module = { name: string; release_status: string; has_access: boolean } | undefined;
export type Pointer = { text: string; module?: string; link?: string };
export function pointer(key: string, feature: (key: string) => Module): Pointer | null {
  const p = PLACES[key]; if (!p) return null; const own = ["poster", "post", "site_check", "task", "calendar"].includes(key);
  const at = key === "ads" && !feature("module.meta_ads")?.has_access && feature("module.google_ads")?.has_access ? "google_ads" : p.module; const f = at ? feature(`module.${at}`) : undefined; const tip = p.tip ? ` ${p.tip}` : "";
  if (!f) return { text: `${p.what} needs a permission your role doesn’t have. Ask an administrator.` };
  if (f.release_status === "in_development") return { text: `${p.what} isn’t ready in Vorynto AI yet.${tip}` };
  if (!f.has_access) return { text: `${p.what} isn’t in your plan.${tip}`, module: at, link: `See ${f.name}` };
  return own ? { text: `${p.what} needs a permission your role doesn’t have. Ask an administrator.` } : { text: `${p.what} can’t be part of a plan yet, but you can do it yourself.`, module: at, link: `Open ${f.name}` };
}
