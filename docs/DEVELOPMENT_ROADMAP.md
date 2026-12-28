# Roadmap

| Phase | Scope | State |
|---|---|---|
| 1 | Architecture, tenancy, plans, entitlements, Super Admin | Done |
| 2 | Public site, checkout, provisioning, billing portal | Done, except the CMS and live Razorpay |
| 3 | AI gateway, knowledge base, agent framework, approvals, jobs | **Next** |
| 4 | Posters, brand assets, content, video | Planned |
| 5 | Social accounts, calendar, publishing | Planned |
| 6 | Leads, pipelines, WhatsApp | Planned |
| 7 | Meta Ads and Google Ads | Planned |
| 8 | SEO, email, landing pages, reporting | Planned |
| 9 | Voice, workflow automation | Planned |
| 10 | Flutter app | Planned |
| 11 | Security audit, load tests, recovery, launch | Planned |

## Recommended order

**Next: a thin slice of Phases 3 and 4.** One brief produces one on-brand poster, waits for approval and counts against the quota. It proves models, jobs, approvals and metering together, and gives customers the first thing they can use.

## Backlog

**Now**
1. Job queue and worker that call `reserve_usage`, `consume_usage` and `release_usage`
2. Model interface with one local and one hosted provider, and cost logging
3. Approval records and an approvals inbox
4. Brand assets in private storage, counted against the storage limit
5. Poster module: brief, draft, approve, download

**Before launch**
1. Razorpay in test mode, then live
2. Two-factor for staff, then for everyone
3. CAPTCHA
4. Refunds and credit notes
5. Error tracking and uptime alerts

**Start now, because approval takes weeks**
1. Meta business verification and app review
2. Google Ads developer token
3. WhatsApp Business Platform

**Later**
1. Website CMS, blog, help centre
2. Automatic renewals
3. Lead module, then WhatsApp
