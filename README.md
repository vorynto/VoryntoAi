# Vorynto AI

A multi-tenant digital marketing platform by Vorynto Pvt. Ltd. Companies sign up, choose a plan, pay, and get a private workspace. Staff run the business from a Super Admin portal.

The commercial foundation, AI Command Center (beta), WhatsApp practice chats (beta), practice phone calls (beta), ad planning (beta, run by hand), AI Poster Design (beta), Social Media (beta, posted by hand) and Lead Management (beta) work. The other marketing modules are not built yet, and the product says so wherever they appear. See [docs/PROGRESS.md](docs/PROGRESS.md).

## Run it

You need Node 22, pnpm, Docker and ffmpeg (the worker makes videos with it).

```bash
pnpm install
pnpm db:start     # local database, sign-in and mail catcher
pnpm env:local    # writes apps/web/.env.local
pnpm dev          # http://localhost:3000
pnpm worker       # in a second terminal: makes posters and captions
```

Email sent locally appears at http://127.0.0.1:25424. Payments use a test gateway: you choose success or decline.

Posters and captions work without an AI key, using the words in the brief. To add AI copywriting, see [AI providers](docs/INTEGRATIONS.md#ai-providers).

To open `/admin`, sign up, confirm the email, then run `pnpm admin:grant you@example.com`.

## Check it

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm test:db
pnpm build && pnpm test:e2e   # stop pnpm worker first
cd apps/mobile && flutter analyze && flutter test   # the phone app
```

## Read next

[Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_SCHEMA.md) · [Entitlements](docs/SUBSCRIPTION_ENGINE.md) · [Billing](docs/BILLING_ARCHITECTURE.md) · [Provisioning](docs/TENANT_PROVISIONING.md) · [Security](docs/SECURITY.md) · [API](docs/API_CONTRACTS.md) · [Integrations](docs/INTEGRATIONS.md) · [AI design](docs/AI_ARCHITECTURE.md) · [Website](docs/WEBSITE_CMS.md) · [Phone app](docs/PHONE_APP.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Decisions](docs/DECISIONS.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Design](docs/DESIGN_ROADMAP.md) · [Original requirements](docs/PRODUCT_REQUIREMENTS.md)
