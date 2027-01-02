# Vorynto AI — UI development handoff

Company: Vorynto Pvt. Ltd.
Product: Vorynto AI — Marketing OS
Design reference: the supplied static multi-page website (102 HTML documents).
The original live preview was privately hosted at https://vorynto-ai-marketing-os.waxencookie64.chatgpt.site. The local source is authoritative; no access to the hosted preview is needed.

## Start here

1. Extract the ZIP into a reference directory alongside the application repo. Do not overwrite an existing app.
2. Serve `dist/` locally: from this directory run `python -m http.server 8080 --directory dist`, then open http://localhost:8080.
3. Study `dist/style.css` (theme tokens, breakpoints, layouts, animations), `dist/app.js` (shared rendering, page catalog, demo interactions and state) and the 102 generated HTML files.
4. Review `ROUTES.md`, then create a mapping from existing prototype pages to the production Next.js routes.
5. Treat the reference as visual source of truth, not production application logic. All records, payments, metrics, AI activity, integrations and identity are simulated.

## Implementation brief for Claude Code

Act as a senior Next.js / TypeScript / Supabase developer and UI architect. Implement a production-ready version of Vorynto AI using the supplied prototype as the design baseline and the owner's full product requirements as the functional baseline.

- Use Next.js App Router, TypeScript strict mode, React, Tailwind CSS, reusable UI components, accessible forms, Supabase Auth/PostgreSQL/Storage and documented server APIs. The mobile app is Flutter and shares the same secure backend.
- Preserve the existing visual design, including dark navy backgrounds, teal/cyan accents, type hierarchy, spacing, card treatments, 3D-style orbital hero, charts, interactive layouts, and light/dark theme. Use the exact CSS tokens from the reference where feasible. Keep the visual identity original and consistent.
- Build individual routes, not one long page or hash routing. Implement separate route groups/layouts for the public marketing website, authentication/checkout/onboarding, company workspace and Super Admin.
- Recreate all 102 prototype routes, including service detail pages, industry pages, pricing, signup, checkout, support, account and all marketing modules. Preserve the same navigation and direct URL semantics. Reuse components instead of copying generated HTML; use route parameters for services and industries.
- Replace browser-local mock state with typed application state and real Supabase persistence as modules are implemented. Clearly distinguish sandbox fixtures from production. Do not import demo customers as real records.
- Implement secure tenant membership, brand/project scopes, RBAC, RLS, tenant-aware database constraints, subscription entitlements, usage reservations, billing webhooks and reliable provisioning. Enforce authorization and limits on the server and workers, not only in the interface.
- Implement real marketing features incrementally: creative/video studio, social media, Meta/Google Ads, SEO/AEO/GEO, CRM, WhatsApp, calling, email, automation, analytics, landing pages, knowledge base and agent command center. Use official authorized APIs, local-first AI model routing and approval guardrails as defined in the master product prompt.
- Never perform live payments, advertising changes, customer messaging or calls without proper authorization. Implement sandbox integrations first. No secrets in frontend or source control.
- Ensure responsive desktop, tablet and mobile layouts, keyboard navigation, readable contrast, reduced-motion support, loading/error/empty states, and consistent accessible controls. Keep the user-visible theme across navigation.
- Do not assume existing UI demos implement production functions. Implement and test each feature against its requirements. Replace placeholder legal text and demo claims with owner-approved copy before commercial launch.

## Acceptance and development sequence
1. Inspect the existing codebase (if any) and document the route/component mapping and architecture plan.
2. Implement and verify the shared design tokens, global theme, header/footer, sidebar, dashboard shell, forms and cards.
3. Recreate the public pages, auth and checkout/onboarding, then company and admin portal views. Compare the reference and new pages visually using browser screenshots at desktop and mobile widths.
4. Implement auth, tenant isolation, RBAC, billing and entitlements before enabling marketing actions.
5. Add production modules in the agreed development roadmap; test real integrations only with authorized credentials.
6. Run type checks, linting, automated tests, route link checks and tenant-isolation tests. Log deviations from the supplied visual reference and obtain approval on material redesigns.

Do not redesign the product without a clear reason. Retain existing page layouts wherever possible. Begin by reviewing the prototype and proposing a route/component migration plan, then implement the foundation incrementally.
