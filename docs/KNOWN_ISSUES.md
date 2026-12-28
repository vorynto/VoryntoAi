# Known issues

## Before launch

- **No AI module exists yet.** Plans can be bought with a notice. Decide whether to sell before the first module ships.
- **Razorpay has never been run against a real account.**
- **Refunds are manual.** Duplicate and mismatched payments are flagged in Finance; refund them in the gateway dashboard. There are no credit notes.
- **Legal pages are drafts**, and GST treatment needs an accountant.
- **Prices in `seed.sql` are examples.**
- **No two-factor screen.** Supabase has it enabled, but the app cannot enrol anyone. Super Admin accounts should not go live without it.
- **No CAPTCHA** on sign-up, contact or trial.

## Accepted for now

- Subscriptions assigned by staff create no invoice.
- Only INR and Indian tax are supported.
- The content security policy allows inline scripts, because Next.js needs nonces to avoid them.
- Rate limiting trusts the proxy's `X-Forwarded-For`, and lets requests through if the database is unreachable.
- After `supabase db reset` run directly, a local build can serve old plan ids for up to 5 minutes. `pnpm db:reset` clears that cache.
- Admin lists stop at 100 rows, except companies and the audit log, which have pages.
