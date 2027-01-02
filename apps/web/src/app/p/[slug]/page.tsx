import { pageMetadata, PublicPage } from "./public-page";
type P = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export const generateMetadata = async ({ params }: P) => pageMetadata((await params).slug);
export default async function PublicLandingPage({ params, searchParams }: P) { return <PublicPage slug={(await params).slug} query={await searchParams} />; }
