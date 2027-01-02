/* Words and sums for marketing strategies. What is allowed is decided in the database. */
export const GOALS = { leads: "Get more leads", sales: "Win more sales", awareness: "Get better known", visits: "More visits", repeat: "Bring customers back", launch: "Launch something new" } as const;
export const CHANNELS = { meta_ads: "Meta ads", google_ads: "Google ads", social: "Social media", website: "Website", whatsapp: "WhatsApp", email: "Email", event: "Events", referral: "Referrals", other: "Other" } as const;
export const STRATEGY_STATUS = { draft: ["Draft", "neutral"], active: ["Active", "good"], finished: ["Finished", "neutral"] } as const;
export type Share = { channel: string; share: number; plan: string };
/** What each channel gets. The last paise go to the biggest share, so the parts add up when the shares do. */
export function amounts(budget: number, channels: Share[]): number[] {
  const out = channels.map((c) => Math.floor((budget * c.share) / 100)), total = channels.reduce((n, c) => n + c.share, 0);
  if (total === 100 && out.length) { const top = channels.reduce((b, c, i) => (c.share > channels[b]!.share ? i : b), 0); out[top]! += budget - out.reduce((a, b) => a + b, 0); }
  return out;
}
/** How much of the time has passed, from 0 to 100. */
export function elapsed(from: string, to: string, today: string): number {
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000; if (today < from) return 0; if (today > to) return 100;
  return Math.round(((day(today) - day(from) + 1) / (day(to) - day(from) + 1)) * 100);
}
