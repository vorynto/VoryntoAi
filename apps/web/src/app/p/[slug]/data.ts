import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { PublicForm } from "@/app/f/[token]/data";
import { PAGE_SLUG, type PageContent } from "@/lib/landing";
import { serviceClient } from "@/lib/supabase/server";
export type PublicPage = { live: false } | { live: true; address: string | null; content: PageContent; brand: string; company: string; color: string | null; logo: string | null; form: (PublicForm & { token: string }) | null; test: { id: string; content: PageContent; form: (PublicForm & { token: string }) | null } | null; variant?: "a" | "b" };
export const TEST_COOKIE = "page-test";
/** Visitors have no account, so the server asks. The database only ever answers with a published copy. */
export const getPage = cache(async (slug: string) => {
  if (!PAGE_SLUG.test(slug)) return null; const { data, error } = await serviceClient().rpc("get_landing_page", { p_slug: slug }); if (error) throw new Error(error.message); const p = data as unknown as PublicPage | null; if (!p?.live || !p.test) return p;
  // Two versions are being compared. Someone who came before keeps the one they saw.
  const [test, seen] = ((await cookies()).get(TEST_COOKIE)?.value ?? "").split("."); const variant = test === p.test.id && (seen === "a" || seen === "b") ? seen : Math.random() < 0.5 ? "a" : "b";
  return variant === "b" ? { ...p, content: p.test.content, form: p.test.form, variant } : { ...p, variant };
});
