/* Where each thing the search can find lives. `module` hides results of a module the company can't open. */
export type Found = { kind: string; id: string; title: string; detail: string };
export const FOUND: Record<string, { label: string; path: string; module?: string }> = {
  lead: { label: "Leads", path: "modules/crm", module: "module.crm" }, task: { label: "Tasks", path: "tasks" }, post: { label: "Social posts", path: "modules/social", module: "module.social" }, poster: { label: "Posters", path: "modules/poster_design", module: "module.poster_design" },
  video: { label: "Videos", path: "modules/video_studio", module: "module.video_studio" }, meta_ad: { label: "Meta ads", path: "modules/meta_ads", module: "module.meta_ads" }, google_ad: { label: "Google ads", path: "modules/google_ads", module: "module.google_ads" },
  email: { label: "Emails", path: "modules/email", module: "module.email" }, page: { label: "Landing pages", path: "modules/landing_pages", module: "module.landing_pages" }, file: { label: "Files", path: "media" }, plan: { label: "Calendar", path: "calendar" }, brand: { label: "Brands", path: "brands" }, project: { label: "Projects", path: "brands" },
  site: { label: "Websites", path: "modules/seo", module: "module.seo" }, ticket: { label: "Support tickets", path: "support" },
};
export type Hit = { key: string; href: string; title: string; detail: string };
export type Group = { label: string; hits: Hit[] };
/** In the order the database gives, without anything we have no page for. */
export function grouped(rows: Found[], base: string, open: (module: string) => boolean): Group[] {
  const out = new Map<string, Group>();
  for (const r of rows) { const f = Object.hasOwn(FOUND, r.kind) ? FOUND[r.kind]! : null; if (!f || (f.module && !open(f.module))) continue; const g = out.get(f.label) ?? { label: f.label, hits: [] }; out.set(f.label, g); g.hits.push({ key: `${r.kind}:${r.id}:${r.title}`, href: `${base}/${f.path}/${r.id}`, title: r.title, detail: r.detail }); }
  return [...out.values()];
}
/** Menu entries whose name holds every word. */
export const pagesFor = (q: string, pages: { href: string; label: string }[]): Hit[] => { const words = q.toLowerCase().split(/\s+/).filter(Boolean); return words.length ? pages.filter((p) => words.every((w) => p.label.toLowerCase().includes(w))).slice(0, 6).map((p) => ({ key: p.href, href: p.href, title: p.label, detail: "" })) : []; };
