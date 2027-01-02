# Design roadmap

The supplied design (`docs/design-reference/`) is the official look. It is one script that draws 102 pages with sample data, plus one stylesheet. Nothing in it is connected to anything, so it is used for appearance only. The working application stays, and its pages take on the design.

## Phases

| Phase | What | State |
|---|---|---|
| 1. Foundation | Colours, type, dark and light themes, icons, buttons, cards, header, footer, workspace frame | Done |
| 2. Public website | Home, 13 services, 15 industries, pricing, comparison, add-ons, demo, legal and the rest | Done |
| 3. Sign-in, checkout, onboarding | Same cards and forms as the design. Payment result is always read from the order | Done |
| 4. Company workspace | Dashboard, Marketing Strategy, Add-on Marketplace, Integrations and the locked-module card. Modules use the same cards, lists and calendars | Done |
| 5. Super Admin | Overview, Add-ons, AI Agents, Global Knowledge, Creative Templates, System Health and the rest | Done |
| 6. Final check | About 240 pages opened in both themes, on phone and desktop: nothing scrolls sideways, text contrast is at least 4.5, every control has a name, no errors | Done |

## Where each page lives

| In the design | In the app | File under `apps/web/src/app` |
|---|---|---|
| `/` and public pages | same address | `(site)/<address>/page.tsx` |
| `/service/<id>` (13) | same | `(site)/service/[slug]` |
| `/industry/<name>` (15) | same | `(site)/industry/[slug]` |
| `/privacy-policy`, `/terms-and-conditions`, `/refund-and-cancellation-policy`, `/cookie-policy`, `/acceptable-use-policy`, `/data-security` | same | `(site)/[...path]` |
| `/login`, `/signup` | same | `(auth)` |
| `/checkout` | same | `checkout` |
| `/payment-success`, `/payment-failure` | leads to the newest order's real status | `checkout/last` |
| `/onboarding` | `/app/<company>/onboarding` | `app/[slug]/onboarding` |
| `/app/dashboard` | `/app/<company>` | `app/[slug]/page.tsx` |
| `/app/<module>` | `/app/<company>/modules/<key>` | `app/[slug]/modules/<key>`; names in `lib/nav.ts` |
| `/app/media`, `calendar`, `tasks`, `team`, `billing`, `addons`, `integrations`, `support`, `settings` | `/app/<company>/…` | same name |
| `/app/knowledge` | `/app/<company>/modules/command_center/facts` | same |
| `/admin/overview`, `models`, `cms`, `provisioning` | `/admin`, `/admin/ai`, `/admin/website`, `/admin/operations` | `admin/…` |

Short workspace addresses such as `/app/crm` open that page in the person's own workspace. Older public addresses lead to the new ones for good (`lib/content/addresses.ts`).

## Shared parts

`globals.css` (tokens and the orb), `components/ui.tsx`, `icon.tsx`, `theme.tsx`, `shell.tsx`, and `components/site/*`.

## Differences from the design, and why

- Sample people, results, prices and "demo" labels are replaced by real records, or by an empty state. Nothing is invented.
- The strip at the top shows the announcement set in Super Admin, or nothing.
- Symbols are drawn as icons, because some phones turn the original characters into emoji or boxes.
- Service cards show the release state. Prices and limits come from the billing tables.
- Case studies show example workflows until customers agree to be named.
- Working screens such as the AI Command Center, WhatsApp and the lead board keep the layout their real steps need, drawn with the design's cards, buttons and colours.
- Small green labels in the light theme are a shade darker than in the design, so they can be read.
- The chart uses one colour, because it has one series.
- Workspace addresses contain the company, because one person can belong to several.
