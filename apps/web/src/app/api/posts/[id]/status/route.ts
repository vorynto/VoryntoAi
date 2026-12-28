import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { UUID } from "@/lib/studio";
import { userClient } from "@/lib/supabase/server";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = UUID.test(id) && (await getUser()) ? await (await userClient()).from("social_posts").select("status").eq("id", id).maybeSingle() : { data: null };
  return NextResponse.json(data ?? {}, { status: data ? 200 : 404, headers: { "cache-control": "no-store" } });
}
