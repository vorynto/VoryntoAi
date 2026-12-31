/* What an advertising plan is called, and what its results are allowed to say. The database does the arithmetic. */
import { readKeyword, type AdContent, type AdPlatform } from "@vorynto/poster/ads";
import type { Tone } from "@/components/ui";
import { date, money, number } from "./format";
export const AD_SITES = {
  meta_ads: { name: "Meta ads", company: "Meta", tool: "Meta Ads Manager", url: "https://adsmanager.facebook.com/", text: "Text", texts: "Texts" },
  google_ads: { name: "Google ads", company: "Google", tool: "Google Ads", url: "https://ads.google.com/", text: "Description", texts: "Descriptions" },
} as const satisfies Record<AdPlatform, object>;
const states: Record<string, { label: string; tone: Tone }> = {
  writing: { label: "Being written", tone: "neutral" }, draft: { label: "Draft", tone: "neutral" }, in_review: { label: "In review", tone: "warn" }, changes_requested: { label: "Changes requested", tone: "warn" },
  approved: { label: "Ready to set up", tone: "good" }, live: { label: "Running", tone: "good" }, ended: { label: "Ended", tone: "neutral" }, archived: { label: "Archived", tone: "neutral" },
};
export const adState = (status: string) => states[status] ?? { label: status, tone: "neutral" as Tone };
export const adDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
/** The page the ad opens, marked so its enquiries can be counted against this plan. Anything already on the link stays. */
export function trackedLink(url: string, platform: AdPlatform, name: string): string {
  try { const u = new URL(url); for (const [k, v] of [["utm_source", platform], ["utm_campaign", name]] as const) if (!u.searchParams.has(k)) u.searchParams.set(k, v); return u.toString(); } catch { return url; }
}

export type Advice = { code: string; level: "good" | "info" | "warn" | "danger" } & Record<string, unknown>;
export type AdReport = { totals: { spend: number; impressions: number; clicks: number; results: number; days: number; from: string | null; to: string | null }; advice: Advice[] };
/** Says what was seen, then what to consider. Nothing here changes an ad. */
export function adviceText(a: Advice, platform: AdPlatform): { title: string; text: string } | null {
  const m = (k: string) => money(Number(a[k])), n = (k: string) => number(Number(a[k])), tool = AD_SITES[platform].tool;
  switch (a.code) {
    case "past_end": return { title: "This was meant to end", text: `The plan ended on ${date(String(a.day))}. If it’s still on in ${tool}, it’s still spending. Stop it there, then mark it as ended here.` };
    case "stale": return { title: "The results are out of date", text: a.day ? `The last day you entered is ${date(String(a.day))}. Copy the newer numbers from ${tool}.` : `Copy the first week’s numbers from ${tool}.` };
    case "over_total": return { title: "More has been spent than was approved", text: `${m("spend")} so far, against ${m("planned")} for the whole plan. Stop the ad or ask for a new approval.` };
    case "early": return { title: "Too early to judge", text: `There are ${n("days")} days of results. Wait for at least 7 before you change anything, because the first days are often uneven.` };
    case "fast": return { title: "Spending faster than planned", text: `About ${m("per_day")} a day, against ${m("planned")} approved. Check the daily budget in ${tool}.` };
    case "slow": return { title: "Spending much less than planned", text: `About ${m("per_day")} a day, out of ${m("planned")}. The audience or keywords may be too narrow, or the ad may not have passed review.` };
    case "nothing": return { title: "No results yet", text: `${m("spend")} spent without a result, when you hoped for one every ${m("target")}. Check that results are being counted and that the page works. If both are fine, consider stopping it.` };
    case "dear": return { title: "Results cost more than you wanted", text: `${m("cost")} each from ${n("results")} results, against ${m("target")}. The gap is too big to be luck. Try different words, a tighter audience, or put the money elsewhere.` };
    case "cheap": return { title: "Doing better than you hoped", text: `${m("cost")} each from ${n("results")} results, against ${m("target")}. You could plan a bigger budget. Raise it in steps, because costs often rise with it.` };
    case "clicks_only": return { title: "Clicks, but no results", text: `${n("clicks")} clicks and ${m("spend")} spent, with no results. Check that results are being counted, and that the page matches what the ad promises.` };
    case "tired": return { title: "People are clicking less", text: `${n("now")}% of showings were clicked lately, down from ${n("before")}%. ${platform === "meta_ads" ? "People may have seen it too often. Try a new picture or new words." : "Try new words, and check which searches it’s appearing for."}` };
    default: return null;
  }
}

/**
 * Rows for Google Ads Editor, with column names from support.google.com/google-ads/editor/answer/57747.
 * The campaign is paused, and carries no places or bidding, so nothing can be spent until a person finishes it.
 */
export function editorRows(p: { name: string; daily_budget_minor: number; from_day: string; to_day: string; url: string }, c: AdContent, today: string): string[][] {
  const head = ["Campaign", "Campaign type", "Campaign status", "Campaign daily budget", "Networks", "Start date", "End date", "Ad group", "Keyword", "Criterion type", "Ad type", "Status", "Final URL", ...Array.from({ length: 15 }, (_, i) => `Headline ${i + 1}`), ...Array.from({ length: 4 }, (_, i) => `Description ${i + 1}`)];
  const row = (o: Record<string, string>) => head.map((h) => o[h] ?? ""), Campaign = p.name, group = { Campaign, "Ad group": "Ad group 1" };
  return [head,
    row({ Campaign, "Campaign type": "Search", "Campaign status": "Paused", "Campaign daily budget": (p.daily_budget_minor / 100).toFixed(2), Networks: "Google search", "Start date": p.from_day < today ? today : p.from_day, "End date": p.to_day }), row(group),
    ...c.keywords.map((k) => { const { text, match } = readKeyword(k); return row({ ...group, Keyword: text, "Criterion type": match, Status: "Enabled" }); }), ...c.negatives.map((k) => row({ Campaign, Keyword: readKeyword(k).text, "Criterion type": "Campaign negative" })),
    row({ ...group, "Ad type": "Responsive search ad", Status: "Enabled", "Final URL": p.url, ...Object.fromEntries([...c.headlines.map((h, i) => [`Headline ${i + 1}`, h]), ...c.texts.map((t, i) => [`Description ${i + 1}`, t])]) })];
}
