import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { getPage } from "../data";
import { ReportForm } from "./form";
export const metadata: Metadata = { title: { absolute: "Report a page" }, robots: { index: false } };
export default async function Report({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, p = await getPage(slug); if (!p?.live) notFound(); const { branding } = (await getCatalog()).settings;
  return <main className="mx-auto max-w-xl px-5 py-12"><h1 className="text-3xl">Report this page</h1><p className="mt-3 text-muted">This page belongs to {p.brand}. It was made with {branding.product_name}, and our team checks reports about it. To ask the business something, contact them directly instead.</p><div className="mt-8"><ReportForm slug={slug} /></div><p className="mt-8 border-t pt-5 text-sm"><a href={`/p/${slug}`} className="font-semibold text-link">Back to the page</a></p></main>;
}
