import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { describeNotice } from "@/lib/notices";
import { userClient } from "@/lib/supabase/server";
/** With ?open: marks that notification as read and goes to what it is about. With ?list: the latest hundred in words, for the phone app. Without either: how many are unread. Row security limits both to the person signed in. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams; const slug = q.get("workspace") ?? "", open = q.get("open"); const db = await userClient();
  if (open) {
    const { data: n } = /^\d{1,18}$/.test(open) ? await db.from("notifications").select("id, tenant_id, event, data").eq("id", Number(open)).maybeSingle() : { data: null };
    const { data: t } = n ? await db.from("tenants").select("slug").eq("id", n.tenant_id).maybeSingle() : { data: null };
    if (!n || !t) return NextResponse.redirect(new URL("/app", env().NEXT_PUBLIC_SITE_URL), 303);
    await db.rpc("mark_notifications_read", { p_tenant: n.tenant_id, p_notification: n.id });
    return NextResponse.redirect(new URL(`/app/${t.slug}/${describeNotice(n.event, n.data).path}`, env().NEXT_PUBLIC_SITE_URL), 303);
  }
  if (q.has("list")) {
    const { data, error } = await db.from("notifications").select("id, event, data, read_at, created_at, tenants!inner(slug)").eq("tenants.slug", slug).order("id", { ascending: false }).limit(100);
    return NextResponse.json(error ? { error: "Something went wrong on our side. Try again in a moment." } : data.map((n) => ({ id: n.id, ...describeNotice(n.event, n.data), read: n.read_at !== null, at: n.created_at })), { status: error ? 500 : 200, headers: { "cache-control": "no-store" } });
  }
  const { count, error } = await db.from("notifications").select("id, tenants!inner(slug)", { count: "exact", head: true }).eq("tenants.slug", slug).is("read_at", null);
  return NextResponse.json({ unread: error ? null : (count ?? 0) }, { headers: { "cache-control": "no-store" } });
}
