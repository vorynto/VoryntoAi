# Tenant provisioning

`run_provisioning(order)` runs after a confirmed payment. Everything is one transaction: it all happens or none of it does.

| Step | State |
|---|---|
| Create the tenant and company profile | Built |
| Make the buyer the Company Owner | Built |
| Copy 15 default roles and their permissions | Built |
| Create the subscription, which defines entitlements | Built |
| Issue the invoice | Built |
| Create onboarding tasks | Built |
| Queue the welcome email | Built |
| CRM pipelines, knowledge base, agent settings, storage | Planned, with those modules |

Usage counters are created on first use.

**Repeats:** a finished order returns the same tenant. **Failures:** the transaction rolls back, the error is stored on the job, and the lifecycle job retries it. Staff can also retry in Super Admin, Operations. The payment is recorded separately and survives.

**Other ways in:** `start_trial` (one per person) and `admin_create_company`, which emails an owner invitation.
