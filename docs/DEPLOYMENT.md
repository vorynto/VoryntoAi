# Deployment

The database is deployed (step 1). Nothing else is. This is the runbook.

## What you need

A Supabase project in an Indian region, a host for two containers (Coolify works), a domain with HTTPS, an SMTP provider, and a scheduler. Keep staging and production fully separate, each with its own Supabase project and gateway keys.

## First deployment

1. **Database.** `supabase link --project-ref <ref>`, then `supabase db push`. Do not load `seed.sql`: its prices are examples. **Done** for project `syphgkgmmmbzkcmxlnul` (Mumbai). Its migration records use the file versions, so `supabase db push` applies only new files. It is on the free plan, which [pauses a project after about a week of low activity](https://supabase.com/docs/guides/platform/free-project-pausing) and offers no backup downloads. Upgrade before launch.
2. **Auth settings.** `supabase config push` does not suit production as is, so set these in the dashboard: site URL, redirect URLs (`https://<domain>/**`), email confirmation on, SMTP, and the three templates from `supabase/templates`.
3. **Containers.** Build the `Dockerfile` in the repository root twice:
   - `--target web`: the site. Port 3000, health check `/api/health`.
   - `--target worker`: makes posters and AI captions. No port. Run at least one, or they wait forever. Give it `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` and any AI keys. Allow 512 MB each and at least 60 seconds to stop.
4. **Environment.** Set everything in `apps/web/.env.example`. Use `APP_ENV=production` and fresh random secrets. Values are read when the container starts. Docker's `--env-file` keeps quote marks, so write `EMAIL_FROM` without them or no email will send. AI keys go to the worker only.
5. **Proxy.** The host must overwrite `X-Forwarded-For`, because rate limits use its first address.
6. **Scheduler.** Every 5 minutes: `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/lifecycle`. Alert when it fails: trials, renewals, post reminders and email retries depend on it.
7. **First Super Admin.** Sign up on the site and confirm the email. Then run `DATABASE_URL=<direct connection> pnpm admin:grant <email>`.
8. **Super Admin portal.** Set the invoice issuer, GSTIN, state, contact details and plans.
9. **AI.** Follow [AI providers](INTEGRATIONS.md#ai-providers). Posters and captions work without this, using the customer's own words.
10. **Gateway.** Follow [Razorpay: going live](BILLING_ARCHITECTURE.md#razorpay-going-live).

If the web app runs on Vercel instead of a container, uploads are limited to 4.5 MB there, not the 8 MB the page promises, and the worker still needs its own host.

Watch **Super Admin, AI providers**: it warns when no worker is running and shows the queue.

## Before taking real money

- [ ] Final prices approved
- [ ] At least one paid module released, or a clear pre-order offer
- [ ] Legal pages approved by a lawyer, GST treatment by an accountant
- [ ] Known issues marked "before launch" closed
- [ ] Backups on, and a restore rehearsed

## Later releases

Merge with CI green, apply migrations, then deploy both containers. Write migrations so the previous version still works. To roll back, redeploy the previous image; fix the schema with a new migration.
