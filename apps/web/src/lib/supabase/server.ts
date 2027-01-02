import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { bearer } from "@/lib/phone";

/** Acts as the signed-in user. Row level security applies. Use this by default. */
export async function userClient() {
  const e = env(), token = await phoneToken();
  // The phone app has no cookies. It asks for pictures and files with its own token.
  if (token) return createClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { ...stateless, global: { headers: { Authorization: `Bearer ${token}` } } }) as ReturnType<typeof createServerClient<Database>>;
  const store = await cookies();
  return createServerClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components cannot set cookies; src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** The token a phone app sent with this request, if any. */
export const phoneToken = async () => bearer((await headers()).get("authorization"));
const stateless = { auth: { persistSession: false, autoRefreshToken: false } };
export const anonClient = () => createClient<Database>(env().NEXT_PUBLIC_SUPABASE_URL, env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, stateless);

/** Bypasses row level security. Only for payments, webhooks, jobs and pre-login flows, after the caller has been checked. */
export const serviceClient = () => createClient<Database>(env().NEXT_PUBLIC_SUPABASE_URL, env().SUPABASE_SECRET_KEY, stateless);
