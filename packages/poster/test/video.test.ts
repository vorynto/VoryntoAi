import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { useFonts } from "../src/index.ts";
import type { TextLayer } from "../src/model.ts";
import { layoutText } from "../src/text.ts";
import { part, sceneDocument, type VideoBrand } from "../src/scene.ts";
import { assembleVideo, END_SECONDS, ownScript, subtitleFile, VIDEO_LIMITS, VIDEO_SHAPES, videoBriefSchema, videoProblems, videoSchema, videoSeconds, type Scene, type Video, type VideoShape } from "../src/video.ts";
beforeAll(() => useFonts(fileURLToPath(new URL("../fonts", import.meta.url))));
const P = "00000000-0000-4000-8000-000000000001", Q = "00000000-0000-4000-8000-000000000002";
const brief = (o: object = {}) => videoBriefSchema.parse({ about: "Fresh coffee, roasted weekly. Ground for your filter.", kind: "offer", language: "en", ...o });
const scene = (o: Partial<Scene> = {}): Scene => ({ id: "s1", media: null, start: 0, sound: false, seconds: 4, heading: "Hello", text: "", say: "", look: "lower", move: "in", ...o });
const video = (scenes: Scene[], o: Partial<Video> = {}): Video => ({ v: 1, scenes, end: null, logo: true, join: "fade", subtitles: false, music: null, level: 60, voice: null, ...o });
const brand: VideoBrand = { name: "Kaveri Coffee Roasters and Company", primary: "#7a1f3d", secondary: "#e8a33d", logo: { id: Q, width: 600, height: 200 } };

describe("a video from a brief", () => {
  it("gives each sentence a scene and the offer its own, exactly as typed", () => {
    const b = brief({ offer: "₹499 only, till Sunday", photos: [P, Q], phone: "98400 12345", cta: "Order today" }), v = assembleVideo(b, ownScript(b));
    expect(v.scenes.map((s) => s.heading)).toEqual(["Fresh coffee, roasted weekly", "Ground for your filter", "₹499 only, till Sunday"]); expect(v.scenes.map((s) => s.media)).toEqual([P, Q, P]); expect(v.end).toMatchObject({ phone: "98400 12345", cta: "Order today" }); expect(videoSchema.parse(v)).toEqual(v);
  });
  it("never starts out longer than a video may be", () => {
    const line = { heading: "h".repeat(80), text: "t".repeat(160), say: "s".repeat(160) }, v = assembleVideo(brief({ offer: "o".repeat(80) }), Array.from({ length: 20 }, () => line)); expect(videoSeconds(v)).toBeLessThanOrEqual(VIDEO_LIMITS.seconds); expect(videoProblems(v)).toEqual([]);
  });
  it("says what stops it being made", () => { expect(videoProblems(video([scene(), scene({ heading: " " }), scene({ heading: "", media: P })]))).toEqual(["Scene 2 is empty. Add words or a picture."]); expect(videoProblems(video(Array.from({ length: 5 }, () => scene({ seconds: 15 }))))[0]).toContain("It’s 75 now"); });
  it("times each subtitle to its scene", () => { expect(subtitleFile(video([scene({ say: "One" }), scene({ seconds: 2.5 }), scene({ say: "மூன்று" })]))).toBe("1\n00:00:00,000 --> 00:00:04,000\nOne\n\n2\n00:00:06,500 --> 00:00:10,500\nமூன்று\n"); expect(videoSeconds(video([scene()], { end: { cta: "", phone: "", website: "", place: "" } }))).toBe(4 + END_SECONDS); });
});

const long = (s: string, n: number) => s.repeat(Math.ceil(n / s.length)).slice(0, n).trim(); const words = { en: "Freshly roasted single estate coffee beans ", ta: "புதிதாக வறுத்த காபி கொட்டைகள் ", hi: "ताज़ी भुनी हुई कॉफ़ी की फलियाँ ", one: "Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww" };
describe.each(Object.keys(VIDEO_SHAPES) as VideoShape[])("a %s scene", (shape) => {
  const { width: W, height: H } = VIDEO_SHAPES[shape];
  it.each(Object.entries(words))("fits the longest words it allows (%s)", (_, w) => {
    const full = scene({ heading: long(w, 80), text: long(w, 160), say: long(w, 160) }), end = { cta: long(w, 40), phone: long("98400 12345, ", 40), website: long("kaveri-coffee.example/", 80), place: long(w, 120) };
    for (const look of ["lower", "center", "top"] as const) for (const media of [null, P]) for (const n of [0, 1]) for (const b of [brand, { ...brand, logo: null }]) {
      const d = sceneDocument(video([{ ...full, look, media }], { subtitles: true, end }), n, shape, b), text = d.layers.filter((l): l is TextLayer => l.type === "text"); expect(text.length).toBeGreaterThan(2);
      for (const l of text) { expect(l.y, `${l.id} top`).toBeGreaterThanOrEqual(0); expect(l.y + l.h, `${l.id} bottom`).toBeLessThanOrEqual(H); expect(l.x + l.w).toBeLessThanOrEqual(W); const t = layoutText(l); expect(t.height, `${l.id} overflows`).toBeLessThanOrEqual(l.h + 1); expect(l.size, `${l.id} readable`).toBeGreaterThanOrEqual(20); }
      const solid = d.layers.filter((l) => l.type === "text" || l.id.endsWith("plate")).sort((x, y) => x.y - y.y); solid.slice(1).forEach((l, i) => expect(l.y + 1, `${solid[i]!.id} over ${l.id}`).toBeGreaterThanOrEqual(solid[i]!.y + solid[i]!.h));
    }
  });
});
it("leaves the picture out when a clip plays behind", () => { const v = video([scene({ media: P })]); expect(sceneDocument(v, 0, "tall", brand).layers.some((l) => part(l) === "back")).toBe(true); expect(sceneDocument(v, 0, "tall", brand, true).layers.some((l) => part(l) === "back")).toBe(false); });
