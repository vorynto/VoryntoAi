import "server-only";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { draftMode } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { wordsFor, type Texts } from "./content/words";
import { legalVersion } from "./content/site";
import { anonClient, userClient } from "./supabase/server";
export const SITE_TAG = "site";
export type Post = { slug: string; title: string; summary: string; category: string; cover: string | null; cover_alt: string | null; published_at: string | null; updated_at: string | null };
export type Page = { slug: string; title: string; menu: "none" | "header" | "footer"; updated_at: string | null };
export type Site = { words: Record<string, { version: number | null; text: Texts }>; pages: Page[]; posts: Post[]; redirects: Record<string, string> };
export type Doc = { text: Texts; published_at: string | null; updated_at: string | null };
const EMPTY: Site = { words: {}, pages: [], posts: [], redirects: {} };
const load = unstable_cache(async () => { const { data, error } = await anonClient().rpc("get_site", { p_draft: false }); if (error) throw new Error(`Website content unavailable: ${error.message}`); return data as unknown as Site; }, ["site"], { tags: [SITE_TAG], revalidate: 300 });
const loadDoc = unstable_cache(async (kind: string, slug: string) => { const { data, error } = await anonClient().rpc("get_site_doc", { p_kind: kind, p_slug: slug, p_draft: false }); if (error) throw new Error(`Website content unavailable: ${error.message}`); return data as unknown as Doc | null; }, ["site-doc"], { tags: [SITE_TAG], revalidate: 300 });

/** What visitors see, or the latest saves while a member of our website staff is previewing. The built-in pages keep working when this can't be read. */
export const getSite = cache(async (): Promise<Site & { preview: boolean }> => {
  await connection();
  if ((await draftMode()).isEnabled) { const { data } = await (await userClient()).rpc("get_site", { p_draft: true }); if (data) return { ...(data as unknown as Site), preview: true }; }
  try { return { ...(await load()), preview: false }; } catch (e) { console.error((e as Error).message); return { ...EMPTY, preview: false }; }
});
export const getDoc = cache(async (kind: "post" | "page", slug: string): Promise<Doc | null> => {
  const site = await getSite(); if (!site[kind === "post" ? "posts" : "pages"].some((p) => p.slug === slug)) return null;
  if (site.preview) { const { data, error } = await (await userClient()).rpc("get_site_doc", { p_kind: kind, p_slug: slug, p_draft: true }); if (error) throw new Error(error.message); return data as unknown as Doc | null; }
  return loadDoc(kind, slug);
});
export const getWords = async (key: string) => wordsFor(key, (await getSite()).words[key]?.text);
/** The title and description for search results, as written in Super Admin. */
export const searchWords = (key: string, path: string) => async (): Promise<Metadata> => { const t = await getWords(key); return { ...(t.seo_title && { title: t.seo_title }), ...(t.seo_description && { description: t.seo_description }), alternates: { canonical: path } }; };
/** Recorded when someone agrees to it, so it changes whenever the published text does. */
export const getLegalVersion = async (doc: string) => { const v = (await getSite()).words[`legal-${doc}`]?.version; return v ? `${doc}-v${v}` : legalVersion; };
/** For an address with nothing at it: where it moved to, or "not found". */
export async function moved(path: string): Promise<never> { const { redirects } = await getSite(); if (Object.hasOwn(redirects, path)) permanentRedirect(redirects[path]!); notFound(); }
