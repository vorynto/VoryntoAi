import type { Tone } from "@/components/ui";
export type Channel = { key: string; name: string; max_length: number; needs_media: boolean };
/** What to call a post, given its approval and its date. */
export function postState(p: { status: string; scheduled_at: string | null }, now = Date.now()): { label: string; tone: Tone } {
  if (p.status === "approved") return p.scheduled_at && Date.parse(p.scheduled_at) > now ? { label: "Scheduled", tone: "good" } : { label: "Ready to post", tone: "warn" };
  const known: Record<string, { label: string; tone: Tone }> = {
    generating: { label: "Being written", tone: "neutral" }, draft: { label: "Draft", tone: "neutral" }, in_review: { label: "In review", tone: "warn" }, changes_requested: { label: "Changes requested", tone: "warn" },
    posted: { label: "Posted", tone: "good" }, skipped: { label: "Skipped", tone: "neutral" }, failed: { label: "Failed", tone: "danger" }, cancelled: { label: "Cancelled", tone: "neutral" }, archived: { label: "Archived", tone: "neutral" },
  };
  return known[p.status] ?? { label: p.status, tone: "neutral" };
}
/** X only allows long posts on paid accounts. */
export const captionWarning = (channel: Channel, text: string) =>
  text.length > channel.max_length ? `Too long for ${channel.name}. Remove ${text.length - channel.max_length} characters.` : channel.key === "x" && text.length > 280 ? "Over 280 characters needs a paid X account." : null;
