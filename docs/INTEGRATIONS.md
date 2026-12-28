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
| Self-hosted AI (OpenAI-compatible) | Built, run with a real small model on llama.cpp | [Steps](#ai-providers) |
| Anthropic Claude | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |
| OpenAI | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |

Meta, Google Ads and WhatsApp approvals can take weeks. Apply before the code is needed.

## AI providers

1. Set the key on the **worker** only: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `LOCAL_AI_URL` for your own server. Set `LOCAL_AI_SCHEMA_MODE=json_object` if that server rejects JSON schemas. Restart the worker.
2. In Super Admin, open **AI providers**. The provider should read "Set up on the worker". Enter the model name, prices and daily budget, tick **Use this provider** and save.
3. For Claude or OpenAI, the company's administrator must also tick **Allow outside AI providers** in Settings.
4. Make a poster. The page says which provider wrote it, and **Last 30 days** shows the call and its cost.
5. Check the cost against the provider's own bill, then update the table above.

New adapters follow the payment one: an interface, a stand-in, tests with recorded responses, and a state in this table that changes only after a run with real credentials.
