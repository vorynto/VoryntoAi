import { AdFormPage } from "../../_ads/form-page";
export const metadata = { title: "New Meta ad" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }) { return <AdFormPage slug={(await params).slug} platform="meta_ads" from={(await searchParams).from} />; }
