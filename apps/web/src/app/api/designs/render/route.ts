import { NextResponse } from "next/server";
import { checkDocument, renderSvg } from "@vorynto/poster";
import { getUser } from "@/lib/session";
import { loadImages, parseDocument, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** Draws unsaved work for the editor and lists anything that would look wrong. Nothing is stored. */
export async function POST(req: Request) {
  if (!(await getUser()) || Number(req.headers.get("content-length") ?? 0) > 200_000) return NextResponse.json({}, { status: 404 });
  const body = (await req.json().catch(() => null)) as { design?: string; document?: unknown } | null; const d = parseDocument(body?.document);
  if (!body || !UUID.test(body.design ?? "") || !d.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = await userClient(); const { data: design } = await db.from("designs").select("tenant_id").eq("id", body.design!).maybeSingle();
  if (!design) return NextResponse.json({}, { status: 404 });
  const issues = await checkDocument(d.data, await loadImages(db, design.tenant_id, d.data, "small"));
  return NextResponse.json({ svg: renderSvg(d.data, (id) => `/api/assets/${id}`, { idPrefix: "edit", tag: true }), issues }, { headers: { "cache-control": "no-store" } });
}
