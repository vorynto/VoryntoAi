import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/session";
import { grouped, type Found } from "@/lib/search";
import { getUser } from "@/lib/session";
/** For the search box. The database returns only what this person may read. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams; if (!(await getUser())) return NextResponse.json({ groups: [] }, { status: 401 });
  const w = await getWorkspace(q.get("slug") ?? ""); const { data, error } = await w.db.rpc("search_workspace", { p_tenant: w.tenant.id, p_query: (q.get("q") ?? "").slice(0, 80) });
  if (error) { console.error("Search failed", error.code, error.message); return NextResponse.json({ groups: [], failed: true }, { status: 503 }); }
  return NextResponse.json({ groups: grouped(data as Found[], `/app/${w.tenant.slug}`, (m) => Boolean(w.feature(m)?.has_access)) }, { headers: { "cache-control": "no-store" } });
}
