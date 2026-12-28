# Progress

## 28 December 2026: AI Poster Design (beta)

**Built and tested:** brief to three editable designs, background worker, brand logo and photos, layer editor with undo and version history, approvals inbox, download as PNG, JPEG, WebP, SVG and PDF, poster quota with refunds on failure, company opt-in for outside AI, AI providers page in Super Admin with budgets and cost log.

**Run with a real model:** a small self-hosted one (Qwen 2.5 1.5B on llama.cpp), brief to finished poster in the browser. Both container images were built and passed the poster browser tests.

**Not verified:** Claude and OpenAI. Their adapters pass tests against a stand-in server but have never run with a real key.

**Not built:** AI-generated pictures, resizing one design to another size, custom sizes, autosave, print colours (CMYK), emails to approvers.

**Next:** see [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

## 28 December 2026: commercial foundation

**Built and tested**
- Public site: home, features, agents, 13 services, 15 industries, live pricing, FAQ, contact, demo, legal drafts
- Sign-up, email confirmation, password reset, sign-in links
- Checkout with GST, coupons, trials, declines, sandbox payment, signed webhooks
- Automatic workspace creation with owner, 15 roles, invoice, checklist and email
- Workspace: dashboard, business profile, brands and projects, team, custom roles, usage, billing, invoices, activity log
- Upgrades, scheduled downgrades, renewals, add-ons, cancellation, grace period, read-only expiry
- Super Admin: overview, companies, assigned subscriptions, overrides, support access, plans, add-ons, coupons, finance, operations, leads, audit log, settings
- Continuous integration file and container image

**Not built:** every AI and marketing module except posters, the CMS, the mobile app. **Not verified:** Razorpay, Google sign-in, any deployment, the CI workflow itself (it first runs on a pull request or on `main`).
