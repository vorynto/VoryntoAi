export const dynamic = "force-dynamic"; // the site URL is only known when the server starts
import type { MetadataRoute } from "next";
import { industries } from "@/lib/content/industries";
import { industryPath, legalPath } from "@/lib/content/addresses";
import { servicePath } from "@/lib/nav";
import { services } from "@/lib/content/services";
import { getHelp } from "@/lib/help";
import { legal } from "@/lib/content/site";
import { getSite } from "@/lib/site";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const help = await getHelp().catch(() => []); // the rest of the map doesn’t depend on it
  const { posts, pages } = await getSite();
  const paths = ["", "/features", "/ai-agents", "/platform-overview", "/integrations", "/plan-comparison", "/add-ons", "/product-demo", "/demo", "/case-studies", "/enterprise-sales", "/industry-solutions", "/pricing", "/frequently-asked-questions", "/about", "/contact", "/book-a-demo", "/help-center", ...help.map((a) => `/help-center/${a.slug}`), ...services.map(servicePath), ...industries.map((i) => industryPath(i.slug)), ...Object.keys(legal).map(legalPath), ...(posts.length ? ["/blog"] : []), ...posts.map((p) => `/blog/${p.slug}`), ...pages.map((p) => `/${p.slug}`)];
  return paths.map((p) => ({ url: `${process.env.NEXT_PUBLIC_SITE_URL}${p}` }));
}
