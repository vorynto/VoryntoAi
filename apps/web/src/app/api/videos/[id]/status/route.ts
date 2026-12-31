import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** "generating" while the script is being written or the file is being made. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { data } = UUID.test(id) && (await getUser()) ? await (await userClient()).from("videos").select("status, video_renders!video_renders_tenant_id_video_id_fkey(status)").eq("id", id).maybeSingle() : { data: null };
  return NextResponse.json(data ? { status: data.status === "writing" || data.video_renders.some((r) => r.status === "making") ? "generating" : data.status } : {}, { status: data ? 200 : 404, headers: { "cache-control": "no-store" } });
}
