# Integrations

| Integration | State | Needed to activate |
|---|---|---|
| Supabase Postgres and Auth | Built, tested locally | A hosted project |
| SMTP | Built, tested with a local mail catcher | A mail provider, SPF, DKIM and DMARC |
| Sandbox gateway | Sandbox | Nothing |
| Razorpay | Adapter written, never run against Razorpay | [Steps](BILLING_ARCHITECTURE.md#razorpay-going-live) |
| Google sign-in | Written, hidden, never run | OAuth client in Supabase Auth, then `NEXT_PUBLIC_GOOGLE_AUTH=true` |
| Meta: Facebook, Instagram, Ads | Planned | Business verification and app review |
| Google Ads | Planned | Developer token |
| Search Console, Analytics, Business Profile | Planned | OAuth verification |
| WhatsApp Business Platform | Planned | Business verification, number, approved templates |
| LinkedIn, YouTube | Planned | App review |
| Telephony (Exotel, Twilio, Plivo) | Planned | Account and Indian calling compliance |
| AI models | Planned | [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) |

Meta, Google Ads and WhatsApp approvals can take weeks. Apply before the code is needed.

New adapters follow the payment one: an interface, a stand-in, tests with recorded responses, and a state in this table that changes only after a run with real credentials.
