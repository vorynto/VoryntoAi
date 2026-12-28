export const dynamic = "force-dynamic"; // the site URL is only known when the server starts
import type { MetadataRoute } from "next";
import { industries } from "@/lib/content/industries";
import { services } from "@/lib/content/services";
import { legal } from "@/lib/content/site";
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/features", "/agents", "/industries", "/pricing", "/faq", "/about", "/contact", "/demo", ...services.map((s) => `/services/${s.slug}`), ...industries.map((i) => `/industries/${i.slug}`), ...Object.keys(legal).map((l) => `/legal/${l}`)];
  return paths.map((p) => ({ url: `${process.env.NEXT_PUBLIC_SITE_URL}${p}` }));
}
