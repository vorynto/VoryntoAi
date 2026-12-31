import { AdFormPage } from "../../_ads/form-page";
export const metadata = { title: "New Google ad" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }) { return <AdFormPage slug={(await params).slug} platform="google_ads" from={(await searchParams).from} />; }
