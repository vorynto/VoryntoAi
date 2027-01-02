import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { pageMetadata, PublicPage } from "@/app/p/[slug]/public-page";
import { PAGE_SLUG } from "@/lib/landing";
import { serviceClient } from "@/lib/supabase/server";
/* A company's own address, sent here by next.config.ts. The name comes from the request itself, so our own site never shows anything here. */
type P = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const find = cache(async (path: string) => {
  const host = ((await headers()).get("host") ?? "").split(":")[0]!.toLowerCase(); if (path && !PAGE_SLUG.test(path)) return null;
  const { data, error } = await serviceClient().rpc("get_page_at", { p_host: host, p_path: path }); if (error) throw new Error(error.message); return data as string | null;
});
const wanted = async (params: P["params"]) => { const { path = [] } = await params; if (path.length > 1 && !(path.length === 2 && path[0] === "p")) return null; return { slug: await find(path.at(-1) ?? ""), old: path.length === 2 }; };
export async function generateMetadata({ params }: P): Promise<Metadata> { const w = await wanted(params); return w?.slug ? pageMetadata(w.slug) : { title: { absolute: "Page not found" }, robots: { index: false } }; }
export default async function OwnAddress({ params, searchParams }: P) {
  const w = await wanted(params); if (!w?.slug) notFound(); if (w.old) redirect(`/${w.slug}`); // "Back to the page" and old links
  return <PublicPage slug={w.slug} query={await searchParams} />;
}
