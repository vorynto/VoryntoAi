import type { Tone } from "@/components/ui";
/* What the video studio's states and notes are called on screen. */
const states: Record<string, { label: string; tone: Tone }> = { writing: { label: "Writing", tone: "neutral" }, draft: { label: "Draft", tone: "neutral" }, in_review: { label: "In review", tone: "warn" }, changes_requested: { label: "Changes needed", tone: "warn" }, approved: { label: "Ready to download", tone: "good" }, archived: { label: "Archived", tone: "neutral" } };
export const videoState = (s: string) => states[s] ?? { label: s, tone: "neutral" as Tone };
/** Things the worker noticed that the maker should hear about, as sentences. */
export const videoNote = (n: string): string | null => {
  if (n === "voice_cut") return "Your voice recording is longer than the video, so its end is missing. Give the scenes more time and make it again.";
  const short = /^clip_short:(\d{1,2})$/.exec(n); return short ? `The clip in scene ${short[1]} ends before the scene does, so its last picture stays on screen.` : null;
};
const reasons: Record<string, string> = {
  cancelled: "You cancelled it.", timed_out: "It waited too long to start.", subscription_inactive: "Your subscription stopped including this before it was done.", asset_unavailable: "One of the files is no longer in your library.",
  bad_media: "One of the clips or sounds can’t be read. Try opening it on your computer, or save it again as MP4 or MP3.", clip_too_large: "One of the clips is larger than 4K. Save a smaller copy and use that.", clip_start: "One of the clips is set to start after it has ended. Choose an earlier start.",
};
export const videoFailure = (r: string) => reasons[r] ?? "Something went wrong on our side.";
export const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
/** The length of a recording against the video it's for. Null when it fits. */
export const voiceNote = (voice: number, video: number): string | null => voice > video + 0.3 ? `Your recording is ${clock(voice)} long and the video is ${clock(video)}. The end of the recording won’t be heard.` : null;
