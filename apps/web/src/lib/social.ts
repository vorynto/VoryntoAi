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
export type Auto = { kind: string; is_on: boolean; on_since: string } | undefined;
/** Where one channel of an approved post stands with automatic posting. Null: it's up to a person. */
export function autoState(d: { status: string; state: string; send_at: string | null; error: string | null }, post: { scheduled_at: string | null }, a: Auto): { label: string; tone: Tone; text: string; again: boolean } | null {
  if (d.status !== "pending") return null; if (d.state === "sending") return { label: "Going out now", tone: "neutral", text: "", again: false };
  if (d.state === "unsure") return { label: "Please check", tone: "danger", text: "It may have gone out, but we couldn’t confirm it. Look at your page first, then mark it here.", again: Boolean(a?.is_on) };
  if (d.state === "failed") return { label: "Didn’t go out", tone: "danger", text: `${autoError(d.error)} You can also post it yourself.`, again: Boolean(a?.is_on) };
  if (!a?.is_on) return null; if (d.state === "practised") return { label: "Practised", tone: "neutral", text: "With a real account, this would have gone out. Nothing was published, so post it yourself.", again: true };
  const dated = post.scheduled_at && Date.parse(post.scheduled_at) >= Date.parse(a.on_since); if (d.state === "idle" && (d.send_at || dated)) return d.error ? { label: "Trying again soon", tone: "warn", text: "", again: false } : { label: a.kind === "practice" ? "Practice run when due" : d.send_at ? "Going out now" : "Goes out by itself", tone: "good", text: "", again: !d.send_at };
  return { label: "To do", tone: "warn", text: "", again: true };
}
/** Why it didn't go out, in words. */
export function autoError(code: string | null): string {
  const known: Record<string, string> = { picture_shape: "Instagram doesn’t take a picture this tall or wide. Use a square or portrait one.", picture_small: "The picture is too small for Instagram.", picture: "The picture couldn’t be prepared.", late: "Automatic posting was unavailable when it was due.", not_shared: "The Page is no longer shared with us. Ask our team.", "meta:190": "Facebook refused our connection. Ask our team.", "meta:200": "We’re not allowed to post on this account. Ask our team.", "meta:10": "We’re not allowed to post on this account. Ask our team.", "meta:506": "The same words were posted there just before.", "meta:368": "Facebook has blocked posting on this account for now." };
  return known[code ?? ""] ?? "Facebook or Instagram didn’t accept it.";
}
/** X only allows long posts on paid accounts. */
export const captionWarning = (channel: Channel, text: string) =>
  text.length > channel.max_length ? `Too long for ${channel.name}. Remove ${text.length - channel.max_length} characters.` : channel.key === "x" && text.length > 280 ? "Over 280 characters needs a paid X account." : null;
