# Architecture

Status words used in every document: **built** (works and is tested), **sandbox** (works against a stand-in), **planned** (not started).

## System

```mermaid
flowchart LR
  V[Visitor] & O[Company user] & S[Platform staff] --> W
  subgraph W[apps/web, Next.js]
    P[Public site] ~~~ C[Checkout] ~~~ A["Workspace /app/:slug"] ~~~ D["Super Admin /admin"]
  end
  W -->|user session, RLS applies| DB[(Supabase Postgres)]
  W -->|service key: money and email only| DB
  W --> AU[Supabase Auth]
  G[Payment gateway] -->|signed webhook| W
  CR[Scheduler, every 5 min] -->|Bearer secret| W
  W --> M[SMTP]
  K[apps/worker, Node] -->|service key: takes jobs from the queue| DB
  K --> AI[Self-hosted model, Claude or OpenAI]
  subgraph X[Planned]
    MOB[Flutter app]
  end
  MOB -.->|same database functions| DB
```

## The main decision

Prices, entitlements, payments, provisioning and authorization are Postgres functions, not TypeScript. The web app, the phone app and the future AI workers must all obey the same rules, and the database is the only place none of them can skip. See [DECISIONS.md](DECISIONS.md) D1.

- `public` schema: tables with row level security, plus the functions callers may run.
- `app` schema: internals. Not exposed through the API.

## One request, end to end

1. `src/proxy.ts` refreshes the session and sends signed-out visitors to log in.
2. `getWorkspace(slug)` loads the tenant with the user's own session. Row level security returns nothing to outsiders, so they get a 404.
3. The page reads `get_entitlements`. Locked and full states come from there.
4. A server action writes as the user. Policies and triggers check membership, permission, brand scope, subscription state and quota again.

## Trust boundaries

| Caller | Credential | Reach |
|---|---|---|
| Browser | Session cookie (HTTP only) | Never talks to Supabase directly |
| Server, for a user | The user's JWT | Whatever row level security allows |
| Server, for the platform | Service key | Orders, payments, provisioning, usage metering, email, rate limits |
| Worker | Service key | The job queue, brand files, usage metering |
| Gateway | HMAC over the raw body | The webhook route only |
| Scheduler | `CRON_SECRET` | The lifecycle route only |

## Repository

| Path | Holds |
|---|---|
| `apps/web/src/app/(site)` | Public website |
| `apps/web/src/app/(auth)`, `checkout` | Accounts and purchase |
| `apps/web/src/app/app` | Company workspace |
| `apps/web/src/app/admin` | Super Admin portal |
| `apps/web/src/lib/payments` | Gateway adapters |
| `apps/worker` | Background jobs and AI providers |
| `packages/poster` | Poster and post models, templates, drawing and copy checks, used by web and worker |
| `apps/mobile` | The phone app, in Flutter. It reaches us through `/mobile` on the site: see [PHONE_APP.md](PHONE_APP.md) |
| `supabase/migrations` | Schema and business rules |
| `supabase/tests` | Isolation, billing and concurrency tests |
