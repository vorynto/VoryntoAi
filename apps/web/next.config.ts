import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { oldAddresses, shortAddresses } from "./src/lib/content/addresses";

const dev = process.env.NODE_ENV === "development";
// Large files pass through this site to private storage, with a signed address for each one. The browser never talks to Supabase itself.
const storage = process.env.NEXT_PUBLIC_SUPABASE_URL && `${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin}/storage/v1`;
// Our own names: the site, previews on Vercel, and this machine.
const ours = `(?:${[process.env.NEXT_PUBLIC_SITE_URL && new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname.replaceAll(".", "\\."), "[a-z0-9-]+\\.vercel\\.app", "localhost", "127\\.0\\.0\\.1"].filter(Boolean).join("|")})`;
const csp = [
  "default-src 'self'",
  // Next.js inlines its bootstrap script. Moving to nonces is tracked in docs/KNOWN_ISSUES.md.
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.razorpay.com${dev ? " ws:" : ""}`,
  "media-src 'self'",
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
  // Any other name that reaches us is a company's own address. It shows their landing pages and nothing else of ours: no sign-in, no workspace.
  // What a landing page needs keeps its usual place. Everything else about such an address is decided in app/own.
  // Signed addresses only: nothing else in Supabase can be reached this way.
  rewrites: async () => ({ beforeFiles: [{ source: "/:path((?!_next/|p/[^/]+/(?:image|event|report)|api/(?:human|site-error)$).*)", missing: [{ type: "host", value: ours }], destination: "/own/:path*" }], fallback: [], afterFiles: storage ? [
    { source: "/files/sign/:path*", destination: `${storage}/object/sign/:path*` },
    { source: "/files/upload", destination: `${storage}/upload/resumable/sign` },
    { source: "/files/upload/:id", destination: `${storage}/upload/resumable/sign/:id` },
  ] : [] }),
  redirects: async () => [...oldAddresses().map(([source, destination]) => ({ source, destination, permanent: true })), ...shortAddresses.map(([source, destination]) => ({ source, destination, permanent: false }))],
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
    // Private files: Vercel must not keep copies of what it passes on.
    { source: "/files/:path*", headers: [{ key: "x-vercel-enable-rewrite-caching", value: "0" }] },
    { source: "/auth/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    { source: "/visit/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    { source: "/invite/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
  ],
};
export default config;
