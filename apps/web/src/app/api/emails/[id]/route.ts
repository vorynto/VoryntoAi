import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
/** "generating" while the words are being written. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { data } = UUID.test(id) && (await getUser()) ? await (await userClient()).from("emails").select("status").eq("id", id).maybeSingle() : { data: null };
  return NextResponse.json(data ? { status: data.status === "writing" ? "generating" : data.status } : {}, { status: data ? 200 : 404, headers: { "cache-control": "no-store" } });
}
