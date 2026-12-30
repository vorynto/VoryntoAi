import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
// Large files go between the browser and private storage, with a signed address for each one. Nothing else in Supabase is reached from the browser.
const files = process.env.NEXT_PUBLIC_SUPABASE_URL ? ` ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin}/storage/v1/` : "";
const csp = [
  "default-src 'self'",
  // Next.js inlines its bootstrap script. Moving to nonces is tracked in docs/KNOWN_ISSUES.md.
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.razorpay.com${files}${dev ? " ws:" : ""}`,
  `media-src 'self'${files}`,
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.razorpay.com",
  "object-src 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@vorynto/poster"],
  serverExternalPackages: ["harfbuzzjs", "sharp"],
  // The poster fonts are read from disk at run time, so a standalone build has to be told to include them.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  outputFileTracingIncludes: { "/**": ["../../packages/poster/fonts/**"] },
  // Logo and photo uploads. The app itself accepts files up to 8 MB.
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      ],
    },
    { source: "/auth/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    { source: "/invite/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
  ],
};
export default config;
