import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/session";
/** Facts belong to three modules. Any one of them opens these pages. */
export async function factsFor(slug: string) {
  const w = await getWorkspace(slug); const usable = (k: string) => { const f = w.feature(k); return Boolean(f?.has_access && f.release_status !== "in_development"); };
  const key = (["command_center", "whatsapp", "voice"] as const).find((k) => usable(`module.${k}`)); if (!key) notFound();
  const base = `/app/${slug}/modules/command_center/facts`; return { w, base, edit: w.can("brands.edit"), from: { href: `/app/${slug}/modules/${key}`, name: { command_center: "AI Command Center", whatsapp: "AI WhatsApp Chatbot", voice: "AI Voice Calling" }[key] } };
}
