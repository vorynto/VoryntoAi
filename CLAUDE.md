# Working on Vorynto AI

Requirements: `docs/PRODUCT_REQUIREMENTS.md`. Current state: `docs/PROGRESS.md`. Commands: `README.md`.

## Rules that are easy to break

- Business rules belong in `supabase/migrations`, not in TypeScript. The interface shows what the database decides.
- Every new tenant table needs `tenant_id`, row level security, and a case in `supabase/tests/isolation.test.ts`.
- New functions are closed by default. Grant them explicitly and update the callable-function snapshot on purpose.
- Use `userClient()` for anything done on a user's behalf. `serviceClient()` is for money, metering, email and rate limits.
- Paid or metered work calls `reserve_usage`, then `consume_usage` or `release_usage`.
- Prices and limits come from `getCatalog()`. Never type one into a page. Call `updateTag(CATALOG_TAG)` after changing them.
- Send every function argument that has no SQL default, even as `null`.
- Never edit a deployed migration. Add a new one, then run `pnpm db:types`.
- Do not call an integration working until it has run with real credentials. Do not mark a module `available` before customers can use it.
- No invented testimonials, logos or results.
- Do not deploy, spend, message customers or run destructive database commands without being asked.

## Next.js 16

`src/proxy.ts` replaces middleware. `params`, `searchParams`, `cookies()` and `headers()` are async.

## Before you finish

Run lint, typecheck and all three test suites. Update `docs/PROGRESS.md`, and `docs/KNOWN_ISSUES.md` or `docs/DECISIONS.md` if they changed.
