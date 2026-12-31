import { AdList } from "../_ads/list-page";
export const metadata = { title: "Google ads" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string; page?: string }> }) { return <AdList slug={(await params).slug} platform="google_ads" q={await searchParams} />; }
