import "server-only";
import path from "node:path";
import sharp from "sharp";
import { documentSchema, useFonts as setFontFolder, type PosterDocument } from "@vorynto/poster";
import { serviceClient } from "./supabase/server";

setFontFolder(path.join(process.cwd(), "../../packages/poster/fonts"));

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type Db = Awaited<ReturnType<typeof import("./supabase/server").userClient>>;
export const BUCKET = "brand-assets"; // pictures. Larger files are in media-store.ts

/** Files are stored privately. Call this only with a row the signed-in user was allowed to read. */
export async function download(storagePath: string) {
  const { data, error } = await serviceClient().storage.from(BUCKET).download(storagePath);
  if (error || !data) throw new Error("asset_unavailable");
  return Buffer.from(await data.arrayBuffer());
}

// Small copies for previews and checks. An asset never changes once uploaded, so the id is a safe key.
const small = new Map<string, string>();
async function smallCopy(id: string, storagePath: string) {
  let uri = small.get(id);
  if (!uri) {
    // JPEG or PNG: the library that draws the poster leaves out WebP pictures without saying so.
    const img = sharp(await download(storagePath)); const clear = (await img.metadata()).hasAlpha; const sized = img.resize(1200, 1200, { fit: "inside", withoutEnlargement: true });
    uri = `data:image/${clear ? "png" : "jpeg"};base64,${(await (clear ? sized.png() : sized.jpeg({ quality: 88 })).toBuffer()).toString("base64")}`;
    if (small.size >= 60) small.delete(small.keys().next().value!);
    small.set(id, uri);
  }
  return uri;
}

/** Loads the pictures a poster uses. The caller's own database access decides which rows come back. */
export async function loadImages(db: Db, tenant: string, d: PosterDocument, size: "small" | "full") {
  const ids = [...new Set(d.layers.flatMap((l) => (l.type === "image" ? [l.assetId] : [])))];
  if (!ids.length) return () => undefined;
  const { data } = await db.from("brand_assets").select("id, storage_path, mime").eq("tenant_id", tenant).in("id", ids);
  const all = new Map(await Promise.all((data ?? []).map(async (a) => [a.id, size === "small" ? await smallCopy(a.id, a.storage_path) : `data:${a.mime};base64,${(await download(a.storage_path)).toString("base64")}`] as const)));
  return (id: string) => all.get(id);
}
export const parseDocument = (v: unknown) => documentSchema.safeParse(v);

/** Full-size files are heavy to draw, so one server draws two at a time and the rest wait their turn. */
let running = 0; const waiting: (() => void)[] = [];
export async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => waiting.push(r)); else running++;
  try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else running--; }
}

export class UploadError extends Error {}
/** Re-encodes every upload. That strips location data and anything hidden in the file, and rejects what isn't really a picture. */
export async function prepareImage(file: File, kind: "logo" | "photo") {
  if (file.size > 8 * 1024 * 1024) throw new UploadError("Choose a file under 8 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  try {
    const img = sharp(input, { limitInputPixels: 60_000_000 }); const { format } = await img.metadata();
    if (!["png", "jpeg", "webp"].includes(format ?? "")) throw new UploadError("Upload a PNG, JPEG or WebP file.");
    const max = kind === "logo" ? 1600 : 3000; const sized = img.rotate().resize(max, max, { fit: "inside", withoutEnlargement: true });
    const { data, info } = kind === "logo" ? await sized.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true }) : await sized.jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
    if (Math.min(info.width, info.height) < (kind === "logo" ? 40 : 300)) throw new UploadError(kind === "logo" ? "That logo is too small. Upload one at least 40 pixels high." : "That photo is too small. Upload one at least 300 pixels on its shorter side.");
    return { data, width: info.width, height: info.height, mime: kind === "logo" ? "image/png" : "image/jpeg" };
  } catch (e) {
    if (e instanceof UploadError) throw e;
    throw new UploadError("We couldn’t read that file. Upload a PNG, JPEG or WebP picture.");
  }
}
