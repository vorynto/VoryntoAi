"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/form";
import { id, str } from "@/lib/action";
import { dispatchEmails } from "@/lib/email/dispatch";
import { errorMessage } from "@/lib/errors";
import { toCode } from "@/lib/format";
import { HELP_TAG } from "@/lib/help";
import { getStaff } from "@/lib/session";
import { UploadError } from "@/lib/studio";
import { attach, readFile } from "@/lib/support-files";
/* Every function runs as the staff member. The database checks support.manage or help.manage. */
export async function answer(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(); let file; try { file = await readFile(d); } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  const then = str(d, "then"); const { data, error } = await db.rpc("admin_reply_ticket", { p_ticket: str(d, "ticket"), p_body: str(d, "body"), p_then: then }); if (error) return { error: errorMessage(error) };
  const lost = await attach(db, data, str(d, "tenant"), file); after(() => dispatchEmails()); revalidatePath("/admin/support", "layout");
  return { ok: `${then === "note" ? "Note added. The customer can’t see it." : "Sent to the customer."}${lost ? ` The file was left out: ${lost}` : ""}` };
}
export async function updateTicket(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_update_ticket", { p_ticket: str(d, "ticket"), p_status: str(d, "status"), p_priority: str(d, "priority"), p_category: str(d, "category"), p_assigned_to: id(d, "assigned_to") as string });
  if (error) return { error: errorMessage(error) }; after(() => dispatchEmails()); revalidatePath("/admin/support", "layout"); return { ok: "Saved." };
}
export async function saveArticle(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const article = id(d, "article"), title = str(d, "title"), slug = toCode(str(d, "slug") || title).replace(/_/g, "-").replace(/-+/g, "-").slice(0, 80).replace(/-$/, ""); if (slug.length < 3) return { error: "Give it a web address with at least 3 letters or numbers." };
  const { data, error } = await db.rpc("admin_save_article", { p_article: article as string, p_version: Number(str(d, "version")) || 0, p_slug: slug, p_section: str(d, "section"), p_title: title, p_summary: str(d, "summary"), p_body: str(d, "body"), p_published: d.get("published") === "on", p_sort: Number(str(d, "sort")) || 100 });
  if (error) return { error: error.code === "23505" ? "Another article already uses that web address." : errorMessage(error) }; updateTag(HELP_TAG); revalidatePath("/admin/help", "layout");
  if (article) return { ok: "Saved." }; redirect(`/admin/help/${data}`);
}
export async function deleteArticle(_: ActionState, d: FormData): Promise<ActionState> {
  const { db } = await getStaff(); const { error } = await db.rpc("admin_delete_article", { p_article: str(d, "article") }); if (error) return { error: errorMessage(error) }; updateTag(HELP_TAG); revalidatePath("/admin/help", "layout"); redirect("/admin/help");
}
