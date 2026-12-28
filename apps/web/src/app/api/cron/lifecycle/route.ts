import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { dispatchEmails } from "@/lib/email/dispatch";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/server";
const digest = (s: string) => createHash("sha256").update(s).digest();
/** Call every 5 minutes. Safe to run twice at once. */
export async function POST(req: Request) {
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${env().CRON_SECRET}`))) return new Response(null, { status: 401 });
  const { data, error } = await serviceClient().rpc("run_subscription_lifecycle");
  if (error) console.error("Lifecycle run failed", error);
  const email = await dispatchEmails(100);
  return NextResponse.json({ lifecycle: error ? "failed" : data, email }, { status: error ? 500 : 200 });
}
