# Deployment

Nothing has been deployed. This is the runbook.

## What you need

A Supabase project in an Indian region, a host for one container (Coolify works), a domain with HTTPS, an SMTP provider, and a scheduler. Keep staging and production fully separate, each with its own Supabase project and gateway keys.

## First deployment

1. **Database.** `supabase link --project-ref <ref>`, then `supabase db push`. Do not load `seed.sql`: its prices are examples.
2. **Auth settings.** `supabase config push` does not suit production as is, so set these in the dashboard: site URL, redirect URLs (`https://<domain>/**`), email confirmation on, SMTP, and the three templates from `supabase/templates`.
3. **Container.** Build the `Dockerfile` in the repository root. Port 3000, health check `/api/health`.
4. **Environment.** Set everything in `apps/web/.env.example`. Use `APP_ENV=production` and fresh random secrets. Values are read when the container starts.
5. **Proxy.** The host must overwrite `X-Forwarded-For`, because rate limits use its first address.
6. **Scheduler.** Every 5 minutes: `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/lifecycle`. Alert when it fails: trials, renewals and email retries depend on it.
7. **First Super Admin.** Sign up on the site and confirm the email. Then run `DATABASE_URL=<direct connection> pnpm admin:grant <email>`.
8. **Super Admin portal.** Set the invoice issuer, GSTIN, state, contact details and plans.
9. **Gateway.** Follow [Razorpay: going live](BILLING_ARCHITECTURE.md#razorpay-going-live).

## Before taking real money

- [ ] Final prices approved
- [ ] At least one paid module released, or a clear pre-order offer
- [ ] Legal pages approved by a lawyer, GST treatment by an accountant
- [ ] Known issues marked "before launch" closed
- [ ] Backups on, and a restore rehearsed

## Later releases

Merge with CI green, apply migrations, then deploy the container. Write migrations so the previous version still works. To roll back, redeploy the previous image; fix the schema with a new migration.
