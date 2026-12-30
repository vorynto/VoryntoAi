import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** For the waiting page. A request that was removed counts as finished, so the page refreshes. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = UUID.test(id) && (await getUser()) ? await (await userClient()).from("commands").select("status").eq("id", id).maybeSingle() : { data: null };
  return NextResponse.json({ status: data ? (data.status === "planning" ? "generating" : data.status) : "gone" }, { headers: { "cache-control": "no-store" } });
}
