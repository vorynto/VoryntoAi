import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
/** Whether a payment went through is read from the order, never from the address somebody opened. */
export default async function LastOrder() {
  const user = await requireUser(), db = await userClient();
  const { data } = await db.from("orders").select("id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  redirect(data ? `/checkout/status/${data.id}` : "/app");
}
