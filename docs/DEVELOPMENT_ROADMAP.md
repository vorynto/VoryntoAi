# Roadmap

| Phase | Scope | State |
|---|---|---|
| 1 | Architecture, tenancy, plans, entitlements, Super Admin | Done |
| 2 | Public site, checkout, provisioning, billing portal | Done, except live Razorpay |
| 3 | AI gateway, knowledge base, agent framework, approvals, jobs | Model interface, jobs, approvals, saved facts, document upload and a planner done. The other agents planned |
| 4 | Posters, brand assets, content, video | Posters, brand assets and videos in beta. Computer voice planned |
| 5 | Social accounts, calendar, publishing | Captions, calendar and manual posting in beta. Accounts and publishing planned |
| 6 | Leads, pipelines, WhatsApp | Leads in beta. WhatsApp in beta with practice chats, real numbers wait for Meta |
| 7 | Meta Ads and Google Ads | Planning in beta, run by hand. Connections wait for Meta and Google |
| 8 | SEO, email, landing pages, reporting | Landing pages, reporting and the SEO website check in beta. Email in beta, sending waits for an email service. Search Console planned |
| 9 | Voice, workflow automation | Automations, tasks and notifications in beta. Practice calls in beta, real calls planned |
| 10 | Flutter app | Built. Alerts wait for Firebase, and the stores for accounts. See [PHONE_APP.md](PHONE_APP.md) |
| 11 | Security audit, load tests, recovery, launch | Planned |

## Recommended order

**Next: put posters, social posts and leads in front of a few real companies.** Connect one AI provider, deploy to staging and watch what people change by hand. Start the Meta application the same week.

## Backlog

**Now**
1. Run Claude or OpenAI with a real key, and compare posters and captions in all nine languages
2. Staging deployment with the worker
3. Email to approvers
4. AI-generated backgrounds, behind the same text
5. Check the lead scoring points against real sales

**Before launch**
1. Razorpay in test mode, then live
2. Two-factor for staff, then for everyone (done)
3. CAPTCHA (our own check on public forms is done; also turn it on in Supabase)
4. Refunds and credit notes (done, in practice mode)
5. Error tracking (done) and uptime alerts

**Start now, because approval takes weeks**
1. Meta business verification and app review, for publishing and ads
2. LinkedIn organisation posting access
3. Google Ads developer token
4. WhatsApp Business Platform

**Later**
1. WhatsApp
2. Meta lead forms straight into leads
3. Automatic social publishing
