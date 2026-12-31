import { NextResponse } from "next/server";
import { linkTo } from "@/lib/media-store";
import { getUser } from "@/lib/session";
import { download, UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** A finished video to watch, or its picture. Row level security decides who gets it. The video is sent by storage, from an address that stops working after an hour. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; render: string }> }) {
  const { id, render } = await params, none = new Response(null, { status: 404 }); if (!UUID.test(id) || !UUID.test(render) || !(await getUser())) return none;
  const { data: r } = await (await userClient()).from("video_renders").select("storage_path").eq("id", render).eq("video_id", id).eq("status", "ready").maybeSingle(); if (!r) return none;
  try {
    if (new URL(req.url).searchParams.has("cover")) return new Response(new Uint8Array(await download(r.storage_path)), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400, immutable" } });
    return NextResponse.redirect(await linkTo({ kind: "video", storage_path: r.storage_path }), { status: 307, headers: { "cache-control": "no-store" } });
  } catch { return none; }
}
