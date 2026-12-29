# Subscription and entitlement engine

`get_entitlements(tenant)` answers "what may this company do right now?" for every feature. `authorize_action(tenant, permission, feature, brand)` combines that with the person's role. The interface only displays the answers.

## How an entitlement is worked out

1. Is the company active, and is the subscription in force (`trialing`, `active`, `past_due`, `grace_period`)? If not, access is read-only.
2. Take the plan version the company bought.
3. Add active add-ons.
4. If staff set an unexpired override, it replaces the result.
5. If the feature needs a module, the module must be included too.
6. Subtract usage and open reservations.

States: `included`, `trial`, `limit_reached`, `addon_required`, `upgrade_required`, `not_included`, `suspended`, `subscription_expired`.

## Plan versions

Changing a price or limit publishes a new version. Existing customers keep what they bought until they change plan.

## Metered work

A worker calls `reserve_usage` before it starts, then `consume_usage` or `release_usage`. The key passed in makes each call repeatable. In the test, 100 simultaneous requests against a quota of 30 produce exactly 30 reservations. Abandoned reservations are released by the lifecycle job.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> trialing
  [*] --> active: paid or assigned
  trialing --> active: pays
  trialing --> expired: trial ends
  active --> past_due: period ends
  past_due --> grace_period: after 1 day
  grace_period --> active: pays
  past_due --> active: pays
  grace_period --> suspended: grace ends, read-only
  suspended --> active: pays
  suspended --> expired: 30 days later
  active --> cancelled: cancelled, period ends
  expired --> active: pays
  cancelled --> active: pays
```

Data is never deleted by a lifecycle change. `POST /api/cron/lifecycle` drives it and must run about every 5 minutes.

## Entitlement matrix (development seed, not final prices)

| Feature | Starter | Growth | Professional | Enterprise |
|---|---|---|---|---|
| Team members / brands / projects | 3 / 1 / 5 | 10 / 3 / 25 | 25 / 10 / 100 | Unlimited |
| Command Center, Posters, Video, Social, Meta Ads, CRM | Yes | Yes | Yes | Yes |
| Google Ads, SEO, WhatsApp, Automation, Analytics | No | Yes | Yes | Yes |
| Email, Landing pages | No | No | Yes | Yes |
| Voice | Add-on | Add-on | Add-on | Yes |
| Posters a month | 30 | 100 | 300 | Unlimited |
| Videos a month | 5 | 20 | 60 | Unlimited |
| New leads a month | 500 | 2,500 | 10,000 | Unlimited |
| Landing pages live at once | No | No | 25 | Unlimited |
| WhatsApp conversations a month | No | 1,000 | 5,000 | Unlimited |
| AI credits a month | 1,000 | 5,000 | 20,000 | Unlimited |
| Storage | 5 GB | 25 GB | 100 GB | Unlimited |

Staff change this in Super Admin, Plans and pricing. `supabase/seed.sql` is loaded in development only, so a new production database starts with no plans.

## Release status

Each module is `available`, `beta` or `in_development`. All 14 are `in_development` today, and the site, checkout and workspace say so. The database refuses to sell an add-on whose module is unreleased. Plans that include unreleased modules can be bought, with a notice at checkout.
