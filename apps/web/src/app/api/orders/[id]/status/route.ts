import { NextResponse } from "next/server";
import { provisionOrder } from "@/lib/payments";
import { getUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(); const { id } = await params;
  if (!user || !/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({}, { status: 404 });
  const read = async () => (await (await userClient()).from("orders").select("status, kind, tenant_id").eq("id", id).eq("user_id", user.id).maybeSingle()).data;
  let o = await read();
  if (!o) return NextResponse.json({}, { status: 404 });
  if (o.status === "paid") { await provisionOrder(id).catch((e) => console.error(e)); o = (await read())!; }
  let next: string | undefined;
  if (o.status === "fulfilled" && o.tenant_id) {
    const { data: t } = await (await userClient()).from("tenants").select("slug").eq("id", o.tenant_id).maybeSingle();
    if (t) next = o.kind === "new" ? `/app/${t.slug}/onboarding` : `/app/${t.slug}/billing?updated=1`;
  }
  return NextResponse.json({ status: o.status, next }, { headers: { "cache-control": "no-store" } });
}
