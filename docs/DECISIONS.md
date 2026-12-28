# Decisions

| # | Decision | Why | Cost, and when to revisit |
|---|---|---|---|
| D1 | Business rules live in Postgres functions | Web, mobile and AI workers must share rules that none can skip | SQL is harder to refactor. Covered by tests |
| D2 | One Next.js app for site, workspace and admin | One session, one deployment, no duplicated components | Split admin out if it needs its own network rules |
| D3 | Shared tables with `tenant_id` and row level security | One migration serves every company | Very large customers may need their own project |
| D4 | Plan versions never change | A price edit must not alter what someone already bought | More rows |
| D5 | Customers pay each renewal themselves | Works with every Indian payment method and needs no mandate | Higher churn. Add Razorpay subscriptions |
| D6 | Limits are reserved before work and consumed after | Parallel AI jobs would otherwise overspend a quota | Workers must release on failure |
| D7 | Sandbox gateway uses the real webhook path | Tests exercise the code that will take money | Must stay blocked in production |
| D8 | Email goes through an outbox table | A mail outage cannot undo a purchase | Needs the scheduler |
| D9 | Paths (`/app/company`), not subdomains | No wildcard DNS or per-tenant certificates | Revisit for white labelling |
| D10 | Staff cannot see customer work without a grant | Customers can audit who looked and why | An extra step in support |
| D11 | Unreleased modules are labelled, and their add-ons are not sold | Charging for something unusable invites refunds and complaints | Lifts itself when staff change the status |
| D12 | Expired companies become read-only | People can recover their data and come back | Storage continues to cost money |
| D13 | No shared `packages/` yet | There is only one consumer | Extract when the mobile app or a service needs them |
| D14 | TypeScript 6, not 7 | The lint tooling does not support 7 | Revisit when it does |
| D15 | Rate limits in Postgres | No Redis to run yet | Move when traffic justifies it |
