import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getCatalog();
  const name = settings.branding.product_name;
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL!),
    title: { default: `${name}: AI digital marketing platform`, template: `%s | ${name}` },
    description: "Give your marketing goals to a team of specialised AI agents. They plan, you approve, and every action stays inside the limits you set.",
    openGraph: { siteName: name, type: "website", locale: "en_IN" },
    twitter: { card: "summary_large_image" },
  };
}

const hex = (v: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { branding } = (await getCatalog()).settings;
  return (
    <html lang="en" style={{ "--brand": hex(branding.primary, "#14b8a6"), "--brand-deep": hex(branding.secondary, "#0f3d56") } as React.CSSProperties}>
      <body>{children}</body>
    </html>
  );
}
