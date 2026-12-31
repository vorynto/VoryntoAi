export const dynamic = "force-dynamic"; // the site URL is only known when the server starts
import type { MetadataRoute } from "next";
import { industries } from "@/lib/content/industries";
import { services } from "@/lib/content/services";
import { getHelp } from "@/lib/help";
import { legal } from "@/lib/content/site";
import { getSite } from "@/lib/site";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const help = await getHelp().catch(() => []); // the rest of the map doesn’t depend on it
  const { posts, pages } = await getSite();
  const paths = ["", "/features", "/agents", "/industries", "/pricing", "/faq", "/about", "/contact", "/demo", "/help", ...help.map((a) => `/help/${a.slug}`), ...services.map((s) => `/services/${s.slug}`), ...industries.map((i) => `/industries/${i.slug}`), ...Object.keys(legal).map((l) => `/legal/${l}`), ...(posts.length ? ["/blog"] : []), ...posts.map((p) => `/blog/${p.slug}`), ...pages.map((p) => `/${p.slug}`)];
  return paths.map((p) => ({ url: `${process.env.NEXT_PUBLIC_SITE_URL}${p}` }));
}
