import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { END_SECONDS, JOIN_SECONDS, part, renderSvg, sceneDocument, videoSchema, VIDEO_SHAPES, type ImageSource, type VideoBrand, type VideoShape } from "@vorynto/poster";

export const FPS = 30;
export type MediaFile = { id: string; kind: "photo" | "logo" | "video" | "audio"; mime: string; path: string };
export type RenderJob = { id: string; token: string; tenant_id: string; attempt: number; input: { shape: VideoShape; document: unknown }; brand: { name: string; primary: string | null; secondary: string | null }; media: MediaFile[]; logo: { id: string; width: number; height: number; path: string } | null };
export type Made = { file: string; bytes: number; hash: string; seconds: number; cover: Buffer; notes: string[]; clean: () => Promise<void> };
type Tools = { /** Pictures come back as a data address. */ picture: (path: string) => Promise<string>; /** Saves a sound or a video to a file. */ save: (path: string, to: string) => Promise<void>; signal?: AbortSignal; threads?: number };
/** Something is wrong with a file the customer chose, so trying again won't help. */
export class MediaError extends Error {}

/** Customers' files are opened as exactly the type they were checked to be, and nothing they contain may point ffmpeg at another file or address. */
const demuxer: Record<string, string> = { "video/mp4": "mov", "video/quicktime": "mov", "audio/mp4": "mov", "video/webm": "matroska", "audio/mpeg": "mp3", "audio/wav": "wav" };
const open = (f: { mime: string; file: string }) => { const d = demuxer[f.mime]; if (!d) throw new MediaError("bad_media"); return ["-protocol_whitelist", "file", "-f", d, ...(d === "mov" ? ["-enable_drefs", "0", "-use_absolute_path", "0"] : []), "-i", f.file]; };

function run(program: "ffmpeg" | "ffprobe", args: string[], signal?: AbortSignal, minutes = 6): Promise<string> {
  return new Promise((done, fail) => {
    // A clean environment: nothing here needs the worker's keys.
    const p = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH }, signal, timeout: minutes * 60_000, killSignal: "SIGKILL" }); let out = "", err = "";
    p.stdout.on("data", (b: Buffer) => { if (out.length < 100_000) out += b; }); p.stderr.on("data", (b: Buffer) => { err = (err + b).slice(-2000); });
    p.on("error", fail); p.on("close", (code) => (code === 0 ? done(out) : fail(new Error(`${program} ${code}: ${err.trim().split("\n").slice(-3).join(" ").slice(-300)}`))));
  });
}
async function probe(f: { mime: string; file: string }, signal?: AbortSignal) {
  let r: { streams?: { codec_type: string; width?: number; height?: number }[]; format?: { duration?: string } };
  try { r = JSON.parse(await run("ffprobe", ["-v", "error", ...open(f), "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json"], signal, 1)); } catch (e) { if (signal?.aborted) throw e; throw new MediaError("bad_media"); }
  const video = r.streams?.find((s) => s.codec_type === "video" && s.width); const seconds = Number(r.format?.duration);
  if (video && video.width! * video.height! > 3840 * 2160) throw new MediaError("clip_too_large");
  return { seconds: Number.isFinite(seconds) ? seconds : null, video: Boolean(video), audio: Boolean(r.streams?.some((s) => s.codec_type === "audio")) };
}

const encode = ["-preset", "veryfast", "-crf", "21", "-maxrate", "6M", "-bufsize", "12M", "-profile:v", "high", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
const quick = ["-v", "error", "-nostdin", "-y", "-filter_threads", "2", "-filter_complex_threads", "2"];
/** Makes the video one scene at a time. Each scene keeps its last half second aside for the next one to fade from, so memory doesn't grow with the length. */
export async function renderVideo(job: RenderJob, t: Tools): Promise<Made> {
  const v = videoSchema.parse(job.input.document), shape = job.input.shape, { width: W, height: H } = VIDEO_SHAPES[shape]; const dir = await mkdtemp(join(tmpdir(), "video-")); const clean = () => rm(dir, { recursive: true, force: true });
  const threads = ["-threads", String(t.threads ?? 2)], plain = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo", notes: string[] = [];
  try {
    const brand: VideoBrand = { ...job.brand, logo: job.logo }; const pictures = new Map<string, string>(), files = new Map<string, { mime: string; file: string } & Awaited<ReturnType<typeof probe>>>();
    if (v.logo && job.logo) pictures.set(job.logo.id, await t.picture(job.logo.path));
    const wanted = new Set([...v.scenes.map((s) => s.media), v.music, v.voice].filter(Boolean));
    for (const id of wanted) {
      const m = job.media.find((x) => x.id === id); if (!m) throw new MediaError("asset_unavailable");
      if (m.kind === "photo" || m.kind === "logo") continue; const file = join(dir, `m${files.size}`); await t.save(m.path, file); files.set(m.id, { mime: m.mime, file, ...(await probe({ mime: m.mime, file }, t.signal)) });
    }
    const image: ImageSource = (id) => pictures.get(id); const count = v.scenes.length + (v.end ? 1 : 0), parts: { file: string; at: number; length: number; sound: string | null }[] = []; let cover: Buffer | undefined, tail: string | null = null, total = 0;
    for (let n = 0; n < count; n++) {
      t.signal?.throwIfAborted(); const s = v.scenes[n], joins = n < count - 1 && v.join !== "cut" ? JOIN_SECONDS : 0, seconds = (s?.seconds ?? END_SECONDS) + joins, frames = Math.round(seconds * FPS), kept = frames - Math.round(joins * FPS), clip = s?.media ? files.get(s.media) : undefined;
      if (clip && !clip.video) throw new MediaError("bad_media");
      const photo = s?.media && !clip ? job.media.find((m) => m.id === s.media) : undefined; if (photo) { pictures.clear(); if (v.logo && job.logo) pictures.set(job.logo.id, await t.picture(job.logo.path)); pictures.set(photo.id, await t.picture(photo.path)); }
      const d = sceneDocument(v, n, shape, brand, Boolean(clip)); const has = (p: ReturnType<typeof part>) => d.layers.some((l) => part(l) === p); const move = s?.move ?? "still";
      const draw = async (p: ReturnType<typeof part>, name: string, scale = 1) => { const file = join(dir, `${n}-${name}.png`); await sharp(Buffer.from(renderSvg(d, image, { clear: p !== "back", only: (l) => part(l) === p })), { unlimited: true, density: 72 * scale }).resize(W * scale, H * scale, { fit: "fill" }).png({ compressionLevel: 1 }).toFile(file); return file; };
      if (clip) {
        // A clip that ends early holds its last picture.
        if (clip.seconds !== null && s!.start >= clip.seconds) throw new MediaError("clip_start"); if (clip.seconds !== null && clip.seconds - s!.start < s!.seconds - 0.1) notes.push(`clip_short:${n + 1}`);
      }
      // Drawn larger than needed for a slow move, so it glides instead of stepping from one whole pixel to the next.
      const back = clip ? "" : await draw("back", "back", move === "still" ? 1 : 2), stay = has("still") ? await draw("still", "still") : "", words = has("words") ? await draw("words", "words") : "";
      /** Part of the scene, from one frame for so many frames. */
      const shoot = async (from: number, many: number, to: string, before: string | null, settings: string[]) => {
        const input: string[] = [], chain: string[] = [], long = many / FPS; let last = "bg", at = 0; const picture = (f: string) => { input.push("-framerate", String(FPS), "-i", f); return at++; };
        const hold = `loop=loop=-1:size=1:start=0,trim=end_frame=${many}`; // the same picture again and again, held in memory once
        if (clip) {
          const first = s!.start + from / FPS, late = clip.seconds !== null && first > clip.seconds - 0.2; at++; // past the end, start from the last picture there is
          input.push("-ss", String(late ? Math.max(0, clip.seconds! - 0.2) : first), "-t", String(long), ...threads, ...open(clip));
          chain.push(`[0:v:0]fps=${FPS}${late ? ",reverse,trim=end_frame=1" : ""},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,tpad=stop_mode=clone:stop_duration=${long},trim=duration=${long},setpts=PTS-STARTPTS,format=yuv420p[bg]`);
        } else if (move === "still") { picture(back); chain.push(`[0:v]setsar=1,format=yuv420p,${hold}[bg]`); }
        else { input.push("-i", back); at++; const p = `0.08*(on+${from})/${frames}`; chain.push(`[0:v]zoompan=z='${move === "in" ? `1+${p}` : `1.08-${p}`}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${many}:s=${W}x${H}:fps=${FPS},setsar=1,format=yuv420p[bg]`); }
        if (stay) { const i = picture(stay); chain.push(`[${last}][${i}:v]overlay=0:0[s]`); last = "s"; }
        if (words) {
          const i = picture(words), wait = n ? 0.35 : 0.1; if (from) chain.push(`[${last}][${i}:v]overlay=0:0[x]`);
          else chain.push(`[${i}:v]format=yuva420p,${hold},fade=t=in:st=${wait}:d=0.45:alpha=1[w]`, `[${last}][w]overlay=x=0:y='${Math.round(Math.min(W, H) * 0.035)}*pow(1-clip((t-${wait})/0.6,0,1),3)'[x]`); last = "x";
        }
        if (before) { input.push("-i", before); chain.push(`[${at++}:v]settb=1/${FPS},format=yuv420p[before]`, `[${last}]settb=1/${FPS},format=yuv420p[here]`, `[before][here]xfade=transition=${v.join === "slide" ? "slideleft" : "fade"}:duration=${JOIN_SECONDS}:offset=0[joined]`); last = "joined"; }
        await run("ffmpeg", [...quick, ...input, "-filter_complex", chain.join(";"), "-map", `[${last}]`, "-frames:v", String(many), "-r", String(FPS), "-c:v", "libx264", "-pix_fmt", "yuv420p", ...settings, ...threads, to], t.signal);
      };
      const out = join(dir, `s${n}.mkv`), next = joins ? join(dir, `t${n}.mkv`) : null, sound = clip?.audio && s!.sound ? join(dir, `a${n}.wav`) : null;
      await shoot(0, kept, out, tail, encode); if (next) await shoot(kept, frames - kept, next, null, ["-preset", "ultrafast", "-crf", "10"]);
      const length = frames / FPS;
      if (sound) await run("ffmpeg", [...quick, "-ss", String(s!.start), "-t", String(length), ...open(clip!), "-map", "0:a:0", "-af", `${plain},apad=whole_dur=${length},atrim=duration=${length}`, "-c:a", "pcm_s16le", sound], t.signal, 1);
      parts.push({ file: out, at: total, length, sound }); total += kept / FPS; tail = next;
      if (n === 0) { const pic = join(dir, "cover.png"); await run("ffmpeg", ["-v", "error", "-nostdin", "-y", "-ss", String(Math.min(1.5, kept / FPS / 2)), "-i", out, "-frames:v", "1", "-vf", "scale=-2:720", pic], t.signal, 1); cover = await sharp(pic).jpeg({ quality: 82 }).toBuffer(); }
    }

    // The pictures are finished, so they are only strung together. The sounds are mixed and laid over them.
    const list = join(dir, "list.txt"); await writeFile(list, parts.map((p) => `file '${p.file}'\n`).join("")); total = Math.round(total * 1000) / 1000;
    const input: string[] = ["-f", "concat", "-safe", "0", "-i", list], chain: string[] = [], sounds: string[] = []; let n = 1;
    parts.forEach((p, i) => { if (p.sound) { const fade = v.join === "cut" ? 0.05 : JOIN_SECONDS; input.push("-i", p.sound); chain.push(`[${n++}:a]afade=t=in:d=${i ? fade : 0.05},afade=t=out:st=${(p.length - fade).toFixed(3)}:d=${fade},adelay=${Math.round(p.at * 1000)}:all=1[c${i}]`); sounds.push(`[c${i}]`); } });
    let voice = "";
    if (v.voice) { const f = files.get(v.voice)!; if (!f.audio) throw new MediaError("bad_media"); if (f.seconds !== null && f.seconds > total + 0.3) notes.push("voice_cut"); input.push(...open(f)); chain.push(`[${n++}:a:0]${plain},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=duration=${total},apad=whole_dur=${total}${v.music ? ",asplit=2[voice][key]" : "[voice]"}`); sounds.push("[voice]"); voice = "[key]"; }
    if (v.music && v.level > 0) { const f = files.get(v.music)!; if (!f.audio) throw new MediaError("bad_media"); input.push("-stream_loop", "-1", ...open(f)); chain.push(`[${n++}:a:0]${plain},atrim=duration=${total},volume=${(v.level / 100 * 0.8).toFixed(2)},afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, total - 1.5).toFixed(3)}:d=1.5[music]`); if (voice) { chain.push(`[music]${voice}sidechaincompress=threshold=0.03:ratio=8:attack=120:release=500[under]`); sounds.push("[under]"); } else sounds.push("[music]"); }
    else if (voice && v.music) chain.push(`${voice}anullsink`);
    // Every video carries a sound track, because some places refuse files without one.
    if (!sounds.length) { input.push("-f", "lavfi", "-t", String(total), "-i", "anullsrc=r=48000:cl=stereo"); chain.push(`[${n}:a]anull[mix]`); }
    else chain.push(`${sounds.join("")}amix=inputs=${sounds.length}:normalize=0:duration=longest,alimiter=limit=0.95,apad=whole_dur=${total},atrim=duration=${total}[mix]`);
    const file = join(dir, "video.mp4");
    await run("ffmpeg", ["-v", "error", "-nostdin", "-y", ...input, "-filter_complex", chain.join(";"), "-map", "0:v", "-map", "[mix]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", "-map_metadata", "-1", file], t.signal);
    const hash = createHash("sha256"); for await (const b of createReadStream(file)) hash.update(b as Buffer);
    return { file, bytes: (await stat(file)).size, hash: hash.digest("hex"), seconds: total, cover: cover!, notes, clean };
  } catch (e) { await clean(); throw e; }
}
