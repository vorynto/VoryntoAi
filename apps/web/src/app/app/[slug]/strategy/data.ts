import "server-only";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/session";
import { UUID } from "@/lib/studio";
export async function openStrategy(params: Promise<{ slug: string; id: string }>) {
  const { slug, id } = await params, w = await getWorkspace(slug); if (!UUID.test(id)) notFound();
  const { data: s, error } = await w.db.from("strategies").select("*, brands(name)").eq("tenant_id", w.tenant.id).eq("id", id).maybeSingle(); if (error) throw new Error(error.message); if (!s) notFound();
  return { w, s };
}
