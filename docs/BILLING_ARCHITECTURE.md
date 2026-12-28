# Billing

```mermaid
sequenceDiagram
  actor U as Customer
  participant W as Web server
  participant D as Database
  participant G as Gateway
  U->>W: Sign up, confirm email, choose plan
  W->>D: create_order (price worked out here)
  W->>G: Create gateway order
  U->>G: Pay
  G->>W: Signed webhook
  W->>D: Store event, record_payment (checks amount and currency)
  W->>D: run_provisioning (one transaction)
  U->>W: Status page polls the order
  W-->>U: Workspace ready
```

- The browser never sends a price and never activates anything.
- The browser's success signal is only a prompt to ask the gateway. The webhook completes the order even if the tab is closed.
- 20 simultaneous deliveries of one payment create one company, one subscription and one invoice (tested).
- A wrong amount or a second payment for a paid order is stored, not applied, and shown to staff for refund.

## Order kinds

| Kind | Effect |
|---|---|
| `new` | Creates the company |
| `activate` | Starts a paid plan in an existing workspace |
| `renewal` | Adds a period. Opens 30 days before the end |
| `change` | Upgrade now, paying the difference for the time left |
| `addon` | Adds units until the period ends, or a one-time pack |

Lower plans are scheduled for the next renewal. Renewals are paid by the customer each period; nothing is debited automatically.

## GST and invoices

Same state as the issuer: CGST and SGST. Otherwise: IGST. Rate, issuer, GSTIN and prefix are in Super Admin, Settings. Numbers look like `VAI/2627/00001` and have no gaps within an Indian financial year. **Have an accountant confirm the tax treatment before the first real invoice.**

## Razorpay: going live

The adapter has unit tests against simulated responses. **It has never been run against Razorpay.** To activate it:

1. In a Razorpay test account, create API keys.
2. Add a webhook to `https://<domain>/api/webhooks/razorpay` for `payment.captured` and `payment.failed`, with a new secret.
3. Turn on automatic capture in Razorpay.
4. Set `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
5. In staging, test a success, a decline, a closed tab and a webhook resent from the dashboard. Check that one workspace and one invoice exist.
6. Repeat with live keys and one small real payment, then refund it.

The sandbox gateway refuses to start when `APP_ENV=production`.
