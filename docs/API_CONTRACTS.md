# API contracts

## HTTP

| Route | Caller | Answers |
|---|---|---|
| `POST /api/webhooks/{provider}` | Gateway, signed | 200 done or already done, 401 bad signature, 404 provider not in use, 500 send again |
| `GET /api/orders/{id}/status` | The buyer | Order status, and where to go next |
| `POST /api/cron/lifecycle` | Scheduler, `Authorization: Bearer CRON_SECRET` | Counts of what changed |
| `GET /api/health` | Monitoring | 200 when database and sign-in respond |

## Database functions

Call them through Supabase RPC. Exact types are in `apps/web/src/lib/database.types.ts`. A test fails if this list grows without being reviewed.

| Who | Functions |
|---|---|
| Anyone | `get_public_catalog`, `preview_invitation` |
| Company user | `authorize_action`, `get_entitlements`, `save_role`, `delete_role`, `invite_member`, `revoke_invitation`, `accept_invitation`, `update_member`, `update_company`, `request_upgrade`, `schedule_plan_change`, `clear_scheduled_change`, `set_cancel_at_period_end`, `cancel_addon` |
| Platform staff | `admin_*` |
| Server only | `quote_order`, `create_order`, `attach_provider_order`, `record_payment`, `record_payment_failure`, `complete_free_order`, `run_provisioning`, `start_trial`, `run_subscription_lifecycle`, `reserve_usage`, `consume_usage`, `release_usage`, `check_rate_limit`, `record_consent` |

Business errors are upper-case codes such as `LIMIT_REACHED:brands`. `apps/web/src/lib/errors.ts` turns them into sentences.

A function argument without a SQL default must be sent, even as `null`. Leaving it out makes the function look missing.
