import { industries, type Industry } from "./industries";
import { services, type Service } from "./services";
import { industryPath, legalPath } from "./addresses";
import { servicePath } from "../nav";
import { faqs, legal } from "./site";
/** What a built-in page says, box by box. The text here is the original. Super Admin can put other words over it, and an empty box brings the original back. */
export type Pair = [string, string];
export type Box = { key: string; label: string; type: "line" | "text" | "pairs" | "list"; original: string; hint?: string; max?: number };
export type WordsPage = { key: string; name: string; group: string; path: string; boxes: Box[] };
export type Texts = Record<string, string>;

export const pairsText = (p: readonly (readonly [string, string])[]) => p.map(([a, b]) => `${a}\n${b}`).join("\n\n");
/** The first line of each block is its heading. The rest is its text. */
export const toPairs = (s: string): Pair[] => s.replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => { const [a, ...rest] = b.split("\n"); return [a!.trim(), rest.join("\n").trim()]; });
export const toList = (s: string) => s.replace(/\r/g, "").split("\n").map((x) => x.trim()).filter(Boolean);
const PAIRS = "The first line is the heading, and the lines under it are the text. Leave an empty line before the next one.", LIST = "One on each line.";
const line = (key: string, label: string, original: string, hint?: string): Box => ({ key, label, type: "line", original, hint, max: 200 });
const text = (key: string, label: string, original: string, hint?: string): Box => ({ key, label, type: "text", original, hint, max: 3000 });
const pairs = (key: string, label: string, original: readonly Pair[]): Box => ({ key, label, type: "pairs", original: pairsText(original), hint: PAIRS, max: 30000 });
const list = (key: string, label: string, original: string[]): Box => ({ key, label, type: "list", original: original.join("\n"), hint: LIST, max: 3000 });

export const wordsPages: WordsPage[] = [
  { key: "home", name: "Home page", group: "Main pages", path: "/", boxes: [line("headline", "Main headline", "Marketing. In sync.", "The last sentence is shown in colour."), text("intro", "Text under the headline", "From first creative to final conversion. Plan, create, advertise and grow with a coordinated team of AI agents, guided by your brand."),
    line("services_title", "Heading above the services", "Every channel. One intelligent system."), text("services_intro", "Text above the services", "Buy the whole set or only the parts you need. We release modules one at a time, and each shows where it stands today."),
    line("levels_title", "Heading above the levels of help, on the AI agents page", "You choose how much it does alone"), text("levels_intro", "Text above the levels of help, on the AI agents page", "Start with suggestions. Give it more room when it has earned it. Spending caps and permissions are enforced by the platform at every level.")] },
  { key: "call-to-action", name: "Box at the end of pages", group: "Main pages", path: "/about", boxes: [line("title", "Heading", "Build your marketing team in one workspace."), text("text", "Text", "Pick a plan, confirm your email and your workspace is created straight away.")] },
  { key: "about", name: "About", group: "Main pages", path: "/about", boxes: [line("title", "Heading", "A marketing department for companies that don’t have one"), text("intro", "Text under the heading", "Vorynto Pvt. Ltd. is building one place where a business owner sets the goal and the budget, and specialised AI agents do the preparation."),
    pairs("points", "Points", [["People decide", "AI prepares work. People approve what is published, spent and sent."], ["Claims need proof", "We label what is live and what is not, and we do not publish invented results or testimonials."], ["Your data is yours", "It is kept apart from every other company’s and never used to train shared models without written permission."]]), text("story", "More about the company (optional)", "", "Shown under the points. Leave an empty line between paragraphs, and start a line with ## for a heading.")] },
  { key: "contact", name: "Contact", group: "Main pages", path: "/contact", boxes: [line("title", "Heading", "Talk to us"), text("intro", "Text under the heading", "Questions about plans, modules or an existing workspace."), text("details", "Address, phone and hours (optional)", "", "Shown beside the form, exactly as you type it.")] },
  { key: "footer", name: "Footer and social links", group: "Main pages", path: "/", boxes: [text("line", "Line under the logo", "One connected marketing operating system.\nVorynto Pvt. Ltd."), { key: "social", label: "Social media pages (optional)", type: "pairs", original: "", hint: "The first line is the name, such as Instagram. The second is its address, starting with https://. Leave an empty line before the next one.", max: 3000 }] },
  { key: "faq", name: "Questions and answers", group: "Main pages", path: "/frequently-asked-questions", boxes: [pairs("items", "Questions", faqs)] },
  ...services.map((s): WordsPage => ({ key: `service-${s.slug}`, name: s.title, group: "Services", path: servicePath(s), boxes: [line("headline", "Heading", s.headline), text("problem", "Text under the heading", s.problem), pairs("capabilities", "What it does", s.capabilities), list("steps", "Steps", s.steps), list("uses", "Good for", s.uses), list("integrations", "Works with", s.integrations), pairs("faqs", "Questions", s.faqs)] })),
  ...industries.map((i): WordsPage => ({ key: `industry-${i.slug}`, name: i.name, group: "Industries", path: industryPath(i.slug), boxes: [line("headline", "Heading", i.headline), text("intro", "Text under the heading", i.intro), pairs("jobs", "How it helps", i.jobs), text("care", "Worth checking", i.care)] })),
  ...Object.entries(legal).map(([slug, d]): WordsPage => ({ key: `legal-${slug}`, name: d.title, group: "Legal", path: legalPath(slug), boxes: [line("title", "Heading", d.title), pairs("body", "Sections", d.body), line("approved", "Who approved this text, and when (optional)", "", "Such as: A. Kumar, advocate, 5 January 2027. Leave it empty while a lawyer hasn’t checked it. The page then says that it’s a draft.")] })),
];
export const wordsPage = (key: string) => wordsPages.find((p) => p.key === key);
/** The words to show: what was written over the original, or the original. */
export function wordsFor(key: string, over: Texts | undefined): Texts { const p = wordsPage(key); if (!p) throw new Error(`No words for ${key}`); return Object.fromEntries(p.boxes.map((b) => [b.key, over?.[b.key] || b.original])); }
export const serviceWords = (s: Service, t: Texts): Service => ({ ...s, headline: t.headline!, problem: t.problem!, capabilities: toPairs(t.capabilities!), steps: toList(t.steps!), uses: toList(t.uses!), integrations: toList(t.integrations!), faqs: toPairs(t.faqs!) });
export const industryWords = (i: Industry, t: Texts): Industry => ({ ...i, headline: t.headline!, intro: t.intro!, jobs: toPairs(t.jobs!), care: t.care! });
/** Only addresses a visitor can safely be sent to. */
export const socialLinks = (s: string) => toPairs(s).filter(([name, url]) => name && /^https:\/\/[^\s"<>]+$/.test(url));
