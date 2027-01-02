import { withinRate } from "@/lib/request";
import { recordError, shape } from "@/lib/site-errors";
/** An error that happened in someone's browser. Anyone can call this, so it takes little and not often. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 }); if (Number(req.headers.get("content-length") ?? 1e9) > 4000 || !(await withinRate("site-error", 20, 3600))) return done;
  const b = (await req.json().catch(() => null)) as { path?: unknown; message?: unknown } | null; if (typeof b?.path !== "string" || typeof b.message !== "string" || !b.path.startsWith("/")) return done;
  await recordError("browser", shape(b.path), b.message.slice(0, 1000)); return done;
}
