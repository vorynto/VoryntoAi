/* Shapes and words for landing pages. What may be saved and published is decided in the database. */
export const SECTIONS = {
  hero: "Opening", text: "Text", features: "List of points", products: "Products or services", photos: "Photos", testimonials: "Customer comments", faq: "Questions and answers", cta: "Call to action", form: "Enquiry form",
} as const;
export type SectionType = keyof typeof SECTIONS;
export const ACTIONS = { none: "No button", form: "Go to the enquiry form", whatsapp: "Open a WhatsApp chat", call: "Make a phone call", link: "Open a web address" } as const;
export type Item = { title: string; text: string; note: string; image: string | null };
export type Section = { type: SectionType; heading: string; text: string; image: string | null; button: string; action: keyof typeof ACTIONS; target: string; form: string | null; items: Item[] };
export type PageContent = { sections: Section[]; color: string; phone: string; whatsapp: string; title: string; description: string; index: boolean };

export const emptyItem = (): Item => ({ title: "", text: "", note: "", image: null });
export const newSection = (type: SectionType, rest: Partial<Section> = {}): Section => ({ type, heading: "", text: "", image: null, button: "", action: "none", target: "", form: null, items: [], ...rest });

const ask = { button: "Send an enquiry", action: "form" as const };
/** Starting points. They hold headings only: every fact on the page has to come from the customer. */
export const TEMPLATES: { key: string; name: string; use: string; sections: (form: string | null) => Section[] }[] = [
  { key: "offer", name: "Offer", use: "A festival sale, discount or limited-time deal", sections: (form) => [newSection("hero", ask), newSection("features", { heading: "What’s included" }), newSection("faq", { heading: "Good to know" }), newSection("form", { heading: "Ask about this offer", form })] },
  { key: "service", name: "Service", use: "One service, explained well enough to enquire", sections: (form) => [newSection("hero", ask), newSection("features", { heading: "How we help" }), newSection("text", { heading: "About us" }), newSection("faq", { heading: "Common questions" }), newSection("form", { heading: "Talk to us", form })] },
  { key: "products", name: "Products", use: "A small catalogue with photos and prices", sections: (form) => [newSection("hero", ask), newSection("products", { heading: "Our products" }), newSection("photos", { heading: "Photos" }), newSection("form", { heading: "Ask for a price", form })] },
  { key: "event", name: "Event", use: "An open day, workshop, launch or webinar", sections: (form) => [newSection("hero", { button: "Register", action: "form" }), newSection("text", { heading: "When and where" }), newSection("features", { heading: "What to expect" }), newSection("form", { heading: "Register", form })] },
  { key: "blank", name: "Blank", use: "Just an opening. Add what you need", sections: () => [newSection("hero")] },
];
export const starter = (key: string, form: string | null): PageContent => ({ sections: (TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[0]!).sections(form), color: "", phone: "", whatsapp: "", title: "", description: "", index: false });

export const PAGE_SLUG = /^(?=.{3,60}$)[a-z0-9]+(-[a-z0-9]+)*$/;
/** "Diwali Offer, Chennai!" to "diwali-offer-chennai". */
export const toAddress = (v: string) => v.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 60).replace(/-+$/, "");

/** Black or white, whichever is easier to read on this colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0537 ? "#ffffff" : "#0f1216";
}
export const pageColor = (own: string, brand: string | null) => [own, brand ?? ""].find((c) => /^#[0-9a-f]{6}$/i.test(c)) ?? "#0f3d56";

/** Digits with the country code. A number without one is taken to be Indian, as it is for leads. */
export function fullNumber(v: string) {
  const plus = v.trim().startsWith("+"); let d = v.replace(/\D/g, ""); if (plus) return d;
  if (d.startsWith("00")) return d.slice(2); d = d.replace(/^0+/, ""); return d.length === 12 && d.startsWith("91") ? d : `91${d}`;
}
export function buttonHref(s: Pick<Section, "action" | "target">): string | null {
  if (s.action === "form") return "#enquiry"; if (!s.target) return null;
  if (s.action === "call") return `tel:+${fullNumber(s.target)}`; if (s.action === "whatsapp") return `https://wa.me/${fullNumber(s.target)}`;
  return s.action === "link" && /^https?:\/\//i.test(s.target) ? s.target : null;
}
