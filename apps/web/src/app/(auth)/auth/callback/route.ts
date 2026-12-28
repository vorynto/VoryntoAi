import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
/** OAuth (PKCE) return address. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const ok = code && !(await (await userClient()).auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(new URL(ok ? safeNext(req.nextUrl.searchParams.get("next")) : "/login?error=google", env().NEXT_PUBLIC_SITE_URL));
}
