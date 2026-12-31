"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import sharp from "sharp";
import type { ActionState } from "@/components/form";
import { id, str } from "@/lib/action";
import { toPairs, wordsPage, type Texts } from "@/lib/content/words";
import { errorMessage } from "@/lib/errors";
import { safeNext, toCode } from "@/lib/format";
import { getStaff, requireStaff } from "@/lib/session";
import { SITE_TAG } from "@/lib/site";
import { UploadError, type Db } from "@/lib/studio";
import { serviceClient } from "@/lib/supabase/server";
/* Every function runs as the staff member. The database checks website.edit or website.publish. */
const done = () => { updateTag(SITE_TAG); revalidatePath("/admin/website", "layout"); };
/** Back to the same page, which starts afresh from what is stored and says what happened. */
const back = (path: string, what: string): never => { done(); redirect(`/admin/website/${path}?done=${what}`); };
const then = (d: FormData) => (str(d, "then") === "publish" ? "published" : "saved");
const FIELDS = ["title", "summary", "body", "category", "author", "menu", "seo_title", "seo_description", "cover_alt"];

/** Re-encoded, which strips the location and anything hidden in the file. */
async function addPicture(db: Db, file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new UploadError("Choose a picture under 4 MB."); let out;
  try { const img = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 }); if (!["png", "jpeg", "webp"].includes((await img.metadata()).format ?? "")) throw new Error("format"); out = await img.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true }); } catch { throw new UploadError("We couldn’t read that picture. Use a PNG, JPEG or WebP."); }
  const key = randomUUID(), { error } = await db.rpc("admin_add_site_file", { p_id: key, p_name: file.name, p_bytes: out.data.length, p_width: out.info.width, p_height: out.info.height }); if (error) throw new UploadError(errorMessage(error));
  const service = serviceClient(), up = await service.storage.from("website-files").upload(key, out.data, { contentType: "image/jpeg" }); if (!up.error) return key;
  console.error("Website picture upload failed", up.error.message); await service.from("site_files").delete().eq("id", key); throw new UploadError("The picture didn’t upload. Try again.");
}
async function save(db: Db, d: FormData, kind: string, slug: string, content: Texts): Promise<{ id: string; error?: string }> {
  const doc = id(d, "doc"), version = Number(str(d, "version")) || 0, { data, error } = await db.rpc("admin_save_site_doc", { p_doc: doc as string, p_version: version, p_kind: kind, p_slug: slug, p_content: content }); if (error) return { id: "", error: errorMessage(error) };
  if (str(d, "then") !== "publish") return { id: data };
  const now = await db.from("site_docs").select("version").eq("id", data).single(); if (now.error || now.data.version > version + 1) return { id: data, error: "Your draft is saved but not published, because someone else is changing this too. Refresh the page and check it." };
  const live = await db.rpc("admin_publish_site_doc", { p_doc: data, p_version: now.data.version }); return { id: data, error: live.error ? `Your draft is saved but not published. ${errorMessage(live.error)}` : undefined };
}
export async function saveDoc(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), kind = str(d, "kind") === "page" ? "page" : "post", doc = id(d, "doc"); const content: Texts = Object.fromEntries(FIELDS.map((k) => [k, str(d, k)])); const slug = toCode(str(d, "slug") || str(d, "title").slice(0, 60)).replace(/_/g, "-").replace(/-+/g, "-").replace(/-$/, "");
  if (slug.length < 2) return { error: "Give it a web address with at least 2 English letters or numbers." };
  try { const file = d.get("picture"); content.cover = file instanceof File && file.size ? await addPicture(db, file) : d.get("no_cover") === "on" ? "" : str(d, "cover"); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  if (!content.cover) content.cover_alt = "";
  const r = await save(db, d, kind, slug, content); if (r.id) done(); if (r.error && (doc || !r.id)) return { error: r.error };
  return back(r.id, r.error ? "unpublished" : then(d));
}
export async function saveWords(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), page = wordsPage(str(d, "key")); if (!page) return { error: "That page doesn’t exist." }; const content: Texts = {};
  for (const b of page.boxes) {
    const v = str(d, b.key).replace(/\r/g, ""); if (v.length > b.max!) return { error: `Shorten “${b.label}”.` };
    if (b.type === "pairs" && v) { const bad = toPairs(v).find(([h, t]) => !t || h.length > 200); if (bad) return { error: `“${b.label}”: “${bad[0].slice(0, 60)}” needs a short first line and some text on the line under it.` }; const link = b.key === "social" && toPairs(v).find(([, t]) => !/^https:\/\/[^\s"<>]+$/.test(t)); if (link) return { error: `The address for “${link[0].slice(0, 60)}” must start with https://.` }; }
    if (v && v !== b.original.trim()) content[b.key] = v; // the original words aren't stored, so they can still improve
  }
  if (!id(d, "doc") && !Object.keys(content).length) return { error: "You haven’t changed anything yet." };
  const r = await save(db, d, "words", page.key, content); if (r.id) done(); return r.error ? { error: r.error } : back(`words/${page.key}`, then(d));
}
export async function takeDown(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), archive = str(d, "then") === "archive", { error } = await db.rpc("admin_unpublish_site_doc", { p_doc: str(d, "doc"), p_version: Number(str(d, "version")), p_archive: archive }); if (error) return { error: errorMessage(error) }; return back(str(d, "back"), archive ? "archived" : "down");
}
export async function restore(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), from = Number(str(d, "from")), { error } = await db.rpc("admin_restore_site_doc", { p_doc: str(d, "doc"), p_version: Number(str(d, "version")), p_from: from }); if (error) return { error: errorMessage(error) }; return back(str(d, "back"), "restored");
}
export async function saveRedirect(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), { error } = await db.rpc("admin_save_redirect", { p_from: str(d, "from"), p_to: str(d, "to") }); if (error) return { error: errorMessage(error) }; done(); return { ok: "Saved." };
}
export async function deleteRedirect(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(), { error } = await db.rpc("admin_delete_redirect", { p_from: str(d, "from") }); if (error) return { error: errorMessage(error) }; done(); return { ok: "Removed." };
}
/** Shows this browser the latest saves. The database checks again, on every page, that the person may see them. */
export async function preview(d: FormData) { await requireStaff("website.edit"); (await draftMode()).enable(); redirect(safeNext(str(d, "path"), "/")); }
export async function leavePreview() { (await draftMode()).disable(); redirect("/admin/website"); }
