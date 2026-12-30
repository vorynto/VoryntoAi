/* Words for what the website check finds. The worker decides what is wrong; this explains it. */
type Words = { title: string; why: string; how: string };
export const ISSUES: Record<string, Words> = {
  google_blocked: { title: "Google is told to stay away", why: "Your robots.txt file stops Google from opening your home page, so the site can’t be found by searching.", how: "Ask whoever runs your website to remove the rule that blocks Googlebot in robots.txt." },
  home_hidden: { title: "Your home page asks not to be listed", why: "It carries a “noindex” instruction, so search engines leave it out. This is often left over from when the site was being built.", how: "Remove “noindex” from the home page. In WordPress, untick “Discourage search engines” under Settings, Reading." },
  not_secure: { title: "The site isn’t secure (no https)", why: "Browsers show visitors a “Not secure” warning, and Google prefers secure sites.", how: "Turn on the free SSL certificate in your hosting account, then send all visitors to the https address." },
  broken_links: { title: "Broken links", why: "Visitors who follow these reach an error page and usually leave.", how: "Correct the link on the page shown, or send the old address to a page that works." },
  title_missing: { title: "Pages without a title", why: "The title is the blue line people see in search results. Without one, Google makes one up.", how: "Give each page its own title of up to about 60 characters that says what the page is about." },
  needs_scripts: { title: "Pages that look empty until scripts run", why: "We found almost no words on these pages before their scripts run. Google can usually cope, but many AI assistants and link previews can’t.", how: "Ask your developer to send the main text with the page (server rendering)." },
  title_repeated: { title: "Pages with the same title", why: "When titles match, people and search engines can’t tell the pages apart.", how: "Rewrite each title to describe only that page." },
  description_missing: { title: "Pages without a description", why: "The description often appears under your title in search results. It’s your chance to invite a click.", how: "Write one or two sentences for each page, up to about 155 characters." },
  heading_missing: { title: "Pages without a main heading", why: "The main heading (H1) tells readers and search engines what the page is about.", how: "Add one clear main heading at the top of each page." },
  not_mobile: { title: "Pages not set up for phones", why: "They don’t tell phones how wide to show them, so the text may be tiny.", how: "Ask your developer to add the “viewport” tag, or use a theme made for phones." },
  slow: { title: "Slow pages", why: "These took more than 3 seconds to arrive, measured once from our server. Your visitors may see something different.", how: "Use smaller pictures, turn on caching, and ask your hosting company why the server is slow." },
  http_open: { title: "The old http address still opens", why: "People can still reach the version of your site that isn’t secure, and search engines may see two copies.", how: "Turn on “Force HTTPS” in your hosting account." },
  canonical_away: { title: "Pages that credit another website", why: "Their “canonical” tag says the original is somewhere else, so Google may list that site instead of yours.", how: "Point the canonical tag to the page’s own address, unless this is on purpose." },
  sitemap_missing: { title: "No sitemap", why: "A sitemap lists your pages, so search engines find new ones sooner.", how: "Most website builders can make one. In WordPress, an SEO plugin does it. Name it in robots.txt." },
  data_broken: { title: "Business details that can’t be read", why: "These pages have labels for search engines (structured data), but they contain a mistake, so they’re ignored.", how: "Test the page with Google’s Rich Results Test and correct the error it shows." },
  thin: { title: "Pages with very few words", why: "They have fewer than 100 words, which may not answer what a visitor came for. That’s fine for a contact page.", how: "Add what customers usually ask: what it is, who it’s for, what it costs, how to get it." },
  description_repeated: { title: "Pages with the same description", why: "Each page should give its own reason to visit.", how: "Rewrite the descriptions so that each fits its page." },
  title_long: { title: "Long titles", why: "Search results usually cut a title after about 60 characters.", how: "Put the important words first and shorten the rest." },
  heading_many: { title: "Pages with several main headings", why: "One main heading makes the subject clear. Several blur it.", how: "Keep one H1, and make the others smaller headings (H2)." },
  alt_missing: { title: "Pictures without a description", why: "People who can’t see the picture, and search engines, don’t know what it shows.", how: "Add a short “alt text” to each picture that matters. Leave it empty for decoration." },
  language_missing: { title: "Pages that don’t say their language", why: "Screen readers and translation tools have to guess.", how: "Ask your developer to set the language of the page, such as “en” or “ta”." },
  data_missing: { title: "Business details aren’t labelled on your home page", why: "Labels (structured data) state your name, address and opening hours in a form that search engines and AI assistants read without guessing.", how: "Add “LocalBusiness” or “Organization” structured data. Many SEO plugins have a form for it." },
  page_hidden: { title: "Pages that ask not to be listed", why: "They carry “noindex”, so they won’t appear in search. That’s right for thank-you and login pages.", how: "If a page here should be found, remove “noindex” from it." },
  not_linked: { title: "Pages nothing links to", why: "They’re in your sitemap, but no page on your site leads to them, so visitors won’t find them.", how: "Link to them from a menu or a related page." },
  ai_blocked: { title: "Some AI assistants are told to stay away", why: "Your robots.txt file stops the services shown here. This may be what you want: it also keeps your words out of their training.", how: "If you’d like assistants to be able to mention your business, allow them in robots.txt." },
};
export const issueWords = (code: string): Words => ISSUES[code] ?? { title: code.replace(/_/g, " "), why: "", how: "" };
export const SEVERITY = { high: { label: "Fix first", tone: "danger" }, medium: { label: "Worth fixing", tone: "warn" }, low: { label: "Nice to have", tone: "neutral" } } as const;
export type Severity = keyof typeof SEVERITY;
export type IssueItem = { url: string; from?: string; status?: number; note?: string };
export type Answer = { topic: string; url: string | null; place: "title" | "heading" | "text" | null };
export const PLACE = { title: "In the title", heading: "In a heading", text: "Only in the text" } as const;

/** Why a check gave no result, in words the owner of the site can act on. */
export function failureWords(code: string | null): string {
  const [kind, detail] = (code ?? "").split(/:(.*)/s);
  if (kind === "site_moved") return `This address sends visitors to ${detail}. Add that website instead.`;
  if (kind === "site_error" && detail === "redirects") return "This address keeps sending visitors round in circles. Ask whoever runs the website to check its redirects.";
  if (kind === "site_error") return `The home page answered with an error (${detail}). Check that it opens in your browser, then try again.`;
  return { site_not_found: "We can’t find a website at this address. Check the spelling.", site_private: "This address isn’t on the public internet, so we can’t open it.", site_unreachable: "The website didn’t answer. Check that it opens in your browser, then try again.", site_refused: "The website turns away automatic visitors. Ask whoever runs it to allow VoryntoBot, then try again.", site_not_page: "This address doesn’t open a web page.", timed_out: "The check couldn’t start in time. Try again.", subscription_inactive: "Your subscription ended before the check ran." }[kind!] ?? "Something went wrong on our side. Try again in a moment.";
}
/** What people type, as the front door of a website. Null when it can't be one. */
export function siteAddress(typed: string): string | null {
  const t = typed.trim(); if (!t || /\s/.test(t)) return null;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && !u.username && /^[a-z0-9.-]{3,250}$/.test(u.hostname) && (u.hostname.includes(".") || u.hostname === "localhost") ? u.origin : null; } catch { return null; }
}
export const siteName = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");
export const pathOf = (url: string) => { try { const u = new URL(url); let p = u.pathname + u.search; try { p = decodeURI(p); } catch { /* keep it as it is */ } return p === "/" ? "Home page" : p; } catch { return url; } };
/** What changed since the check before. */
export const compare = (now: string[], before: string[] | null) => ({ added: before ? now.filter((c) => !before.includes(c)) : [], gone: before ? before.filter((c) => !now.includes(c)) : [] });
