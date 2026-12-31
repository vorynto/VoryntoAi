import { AdPlanPage } from "../../_ads/plan-page";
export const metadata = { title: "Google ad" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ entry?: string }> }) { const { slug, id } = await params; return <AdPlanPage slug={slug} platform="google_ads" id={id} entry={(await searchParams).entry} />; }
