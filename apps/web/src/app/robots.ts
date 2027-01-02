import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic"; // APP_ENV is a runtime setting
export default function robots(): MetadataRoute.Robots {
  if (process.env.APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/checkout", "/api", "/auth", "/invite", "/f/", "/book/", "/visit/", "/e/", "/files", "/login", "/signup"] }, sitemap: `${process.env.NEXT_PUBLIC_SITE_URL}/sitemap.xml` };
}
