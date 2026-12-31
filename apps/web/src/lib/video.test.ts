import { expect, it } from "vitest";
import { clock, videoFailure, videoNote, videoState, voiceNote } from "./video";
it("turns what the worker noticed into sentences, and ignores what it doesn't know", () => { expect(videoNote("clip_short:3")).toContain("scene 3"); expect(videoNote("voice_cut")).toContain("longer than the video"); expect(videoNote("<b>")).toBeNull(); expect(videoNote("clip_short:999")).toBeNull(); });
it("names every state, and never shows a raw reason", () => { expect(videoState("approved")).toEqual({ label: "Ready to download", tone: "good" }); expect(videoFailure("ffmpeg exited with 1")).toBe("Something went wrong on our side."); });
it("shows lengths as a clock, and warns only when a recording won't fit", () => { expect([59.6, 65, 8].map(clock)).toEqual(["1:00", "1:05", "0:08"]); expect(voiceNote(20.2, 20)).toBeNull(); expect(voiceNote(31, 20)).toContain("0:31"); });
