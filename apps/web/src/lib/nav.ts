import type { IconName } from "@/components/icon";
/** The design's names and short addresses for each module. The key is the feature's key without "module.". */
export const MODULES: Record<string, { id: string; label: string; icon: IconName }> = {
  command_center: { id: "command", label: "AI Command Center", icon: "command" },
  poster_design: { id: "creative", label: "Creative Studio", icon: "creative" }, video_studio: { id: "video", label: "Video Studio", icon: "video" }, social: { id: "social", label: "Social Media", icon: "social" },
  meta_ads: { id: "meta", label: "Meta Ads", icon: "meta" }, google_ads: { id: "google", label: "Google Ads", icon: "google" }, seo: { id: "seo", label: "SEO & GEO", icon: "seo" },
  crm: { id: "crm", label: "Lead CRM", icon: "crm" }, whatsapp: { id: "whatsapp", label: "WhatsApp Inbox", icon: "whatsapp" }, voice: { id: "calling", label: "AI Calling", icon: "calling" },
  email: { id: "email", label: "Email Marketing", icon: "email" }, automation: { id: "automation", label: "Automations", icon: "automation" }, analytics: { id: "analytics", label: "Analytics", icon: "analytics" }, landing_pages: { id: "landing", label: "Landing Pages", icon: "landing" },
};
export const moduleOf = (feature: string) => MODULES[feature.replace("module.", "")] ?? { id: feature.replace("module.", ""), label: "", icon: "creative" as IconName };
export const servicePath = (s: { feature: string }) => `/service/${moduleOf(s.feature).id}`;

/** Where a short address such as /app/crm leads inside a workspace. */
const PAGES: Record<string, string> = { dashboard: "", media: "media", calendar: "calendar", tasks: "tasks", team: "team", strategy: "strategy", playbook: "playbook", knowledge: "modules/command_center/facts", integrations: "integrations", billing: "billing", addons: "addons", support: "support", settings: "settings", onboarding: "onboarding" };
export function shortcut(id: string): string | null {
  if (Object.hasOwn(PAGES, id)) return PAGES[id]!;
  const m = Object.entries(MODULES).find(([, v]) => v.id === id); return m ? `modules/${m[0]}` : null;
}
/** The line above a page's title. */
export function areaOf(path: string): string | null {
  if (path === "/admin" || path.startsWith("/admin/")) return "Platform"; const [, app, slug, a, b] = path.split("/"); if (app !== "app" || !slug) return null;
  if (a === "modules") return b === "command_center" ? "Workspace" : "Marketing"; if (!a || a === "strategy" || a === "playbook" || a === "notifications") return "Workspace";
  return ["support", "settings", "usage", "activity", "addons", "billing"].includes(a) ? "Account" : "Operations";
}
