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

Lower plans are scheduled for the next renewal. Customers pay each renewal themselves, unless they turn on automatic renewal.

## Automatic renewals

1. Someone who may manage billing approves their card or UPI. ₹1 is taken to check it, and sent back.
2. The limit is twice today's renewal, rounded up to ₹100, and never above ₹15,000 (`autopay_max_minor` in the `billing` setting).
3. Before the period ends, `run_autopay` opens the renewal order and emails the owners the amount and date. The charge comes at least 25 hours later.
4. If a charge fails, it is tried again at least a day later, three times at most.
5. A renewal above the limit is never charged. The owners are asked to pay it.
6. It stops when they turn it off, when the bank cancels it, when the person who approved leaves, or when the plan is cancelled.

The database decides each step. `lib/payments/autopay.ts` only carries it to the gateway. A charge that was sent is never sent again before the gateway says what happened to it.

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

### Automatic renewals with Razorpay

Written from Razorpay's guides and **never run**. Keep `RAZORPAY_AUTOPAY` off until this is done:

1. Ask Razorpay to turn on recurring payments for cards and UPI. It is a separate approval.
2. Add `token.confirmed`, `token.rejected`, `token.cancelled` and `token.paused` to the webhook.
3. Connect email (`SMTP_URL`). Without it automatic renewal is not offered, because people must hear before each charge.
4. In a test account, set `RAZORPAY_AUTOPAY=on` and check what their guides leave open:
   - the fields for the notice before a charge (`notification.token_id`, `notification.payment_after`). Their guide shows them only in the answer
   - that `fail_existing: "0"` returns an existing customer. Two of their pages disagree
   - UPI, whose reference pages could not be opened
   - that the ₹1 goes back, and that turning it off removes the card or UPI at Razorpay
5. Then one small real renewal.

The sandbox gateway refuses to start when `APP_ENV=production`.
