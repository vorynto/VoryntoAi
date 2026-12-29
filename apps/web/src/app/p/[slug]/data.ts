import "server-only";
import { cache } from "react";
import type { PublicForm } from "@/app/f/[token]/data";
import { PAGE_SLUG, type PageContent } from "@/lib/landing";
import { serviceClient } from "@/lib/supabase/server";
export type PublicPage = { live: false } | { live: true; content: PageContent; brand: string; company: string; color: string | null; logo: string | null; form: (PublicForm & { token: string }) | null };
/** Visitors have no account, so the server asks. The database only ever answers with a published copy. */
export const getPage = cache(async (slug: string) => {
  if (!PAGE_SLUG.test(slug)) return null; const { data, error } = await serviceClient().rpc("get_landing_page", { p_slug: slug }); if (error) throw new Error(error.message); return data as unknown as PublicPage | null;
});
