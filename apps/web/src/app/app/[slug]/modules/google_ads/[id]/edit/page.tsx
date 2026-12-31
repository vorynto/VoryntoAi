import { AdFormPage } from "../../../_ads/form-page";
export const metadata = { title: "Change a Google ad" };
export default async function Page({ params }: { params: Promise<{ slug: string; id: string }> }) { const { slug, id } = await params; return <AdFormPage slug={slug} platform="google_ads" edit={id} />; }
