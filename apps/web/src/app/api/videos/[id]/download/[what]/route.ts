import { NextResponse } from "next/server";
import { subtitleFile, videoSchema } from "@vorynto/poster/video";
import { errorMessage } from "@/lib/errors";
import { downloadName } from "@/lib/media";
import { linkTo } from "@/lib/media-store";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
/** The approved video, or its subtitles. The database hands over the approved file only, and records the download. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; what: string }> }) {
  const { id, what } = await params; if (!UUID.test(id) || !["video", "subtitles"].includes(what) || !(await getUser())) return text("Not found", 404);
  const { data, error } = await (await userClient()).rpc("export_video", { p_video: id, p_what: what }); if (error) return text(errorMessage(error), 403);
  const { name, path, document } = data as { name: string; path: string; document: unknown };
  try {
    if (what === "video") return NextResponse.redirect(await linkTo({ kind: "video", storage_path: path }, downloadName(name, "video/mp4")), { status: 307, headers: { "cache-control": "no-store" } });
    const file = `${downloadName(name, "video/mp4").slice(0, -4)}.srt`; return new Response(subtitleFile(videoSchema.parse(document)), { headers: { "content-type": "application/x-subrip; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="subtitles.srt"; filename*=UTF-8''${encodeURIComponent(file)}` } });
  } catch (e) { console.error("Video download failed", e); return text("We couldn’t get that file. Try again in a moment.", 500); }
}
