import { createServerClient } from "@supabase/ssr";
import { stepPending } from "@/lib/second-step";
import { NextResponse, type NextRequest } from "next/server";

/** Refreshes the session cookie and sends signed-out visitors to login. Authorization itself happens in pages, actions and the database. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all, headers) => {
        all.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        all.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const url = request.nextUrl.clone();
    const next = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = next.startsWith("/checkout") ? "/signup" : "/login";
    url.search = `?next=${encodeURIComponent(next)}`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  // Form actions go through: each one checks for itself, and the database refuses them until the code is entered.
  if (!request.headers.has("next-action") && (await stepPending(supabase, data.user))) {
    const url = request.nextUrl.clone(); url.pathname = "/second-step"; url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(url); response.cookies.getAll().forEach((c) => redirect.cookies.set(c)); return redirect;
  }
  return response;
}

export const config = { matcher: ["/app/:path*", "/admin/:path*", "/checkout/:path*", "/account/:path*"] };
