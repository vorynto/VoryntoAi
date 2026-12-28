# Testing

| Suite | Command | Covers |
|---|---|---|
| Unit (13) | `pnpm test` | Gateway signatures, Razorpay mapping, environment rules, redirects, email escaping |
| Database (36) | `pnpm test:db` | Isolation, privilege escalation, payments under concurrency, invoices, GST, quotas, lifecycle |
| Browser (10) | `pnpm test:e2e` | Purchase, decline, trial, invitation, roles, Super Admin, suspension, webhooks, every public page |

Browser tests need `pnpm db:start`, `pnpm env:local` and `pnpm build` first. They and the database tests create data and refuse to run against anything but localhost.

Read local email at http://127.0.0.1:25424.

Not covered: real Razorpay, load, automated accessibility checks, Safari and Firefox, renewals and add-on purchases through the browser (their rules are covered in the database suite).
