# Integrations

| Integration | State | Needed to activate |
|---|---|---|
| Supabase Postgres and Auth | Built, tested locally | A hosted project |
| SMTP | Built, tested with a local mail catcher | A mail provider, SPF, DKIM and DMARC |
| Sandbox gateway | Sandbox | Nothing |
| Razorpay | Adapter written, never run against Razorpay | [Steps](BILLING_ARCHITECTURE.md#razorpay-going-live) |
| Google sign-in | Written, hidden, never run | OAuth client in Supabase Auth, then `NEXT_PUBLIC_GOOGLE_AUTH=true` |
| Facebook and Instagram publishing | Not built. People post by hand | [Steps](#social-publishing) |
| Meta Ads | Planned | Business verification and app review |
| Google Ads | Planned | Developer token |
| Search Console, Analytics, Business Profile | Planned | OAuth verification |
| WhatsApp Business Platform | Planned | Business verification, number, approved templates |
| LinkedIn and X publishing | Not built. People post by hand | [Steps](#social-publishing) |
| YouTube | Planned | App review |
| Telephony (Exotel, Twilio, Plivo) | Planned | Account and Indian calling compliance |
| Self-hosted AI (OpenAI-compatible) | Built, run with a real small model on llama.cpp | [Steps](#ai-providers) |
| Anthropic Claude | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |
| OpenAI | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |

Meta, Google Ads and WhatsApp approvals can take weeks. Apply before the code is needed.

## Social publishing

Nothing below has been tested. Platforms rename permissions, so check their current documentation first.

1. **Apply.**
   - Meta: verify the business, create an app, and request review for posting to Pages (`pages_manage_posts`) and Instagram professional accounts (`instagram_content_publish` or its current name).
   - LinkedIn: request access to post for organisations (`w_organization_social`).
   - X: a developer plan with write access (`tweet.write`). It is charged by X.
   - WhatsApp status: we know of no official way to publish it. It stays manual.
2. **Build account connection** with each platform's official sign-in. Store tokens encrypted and readable only by the worker. Never ask for a customer's password.
3. **Build the publisher** as a new `ai_jobs` kind. It takes posts that are approved and due, sends each pending row in `social_deliveries`, and records the result and link there. Allow a new `method` beside `manual`. A retry must not post twice.
4. **Keep the rules.** Only the approved version goes out, and a company chooses automatic publishing for each account.
5. **Test** with a private test account per platform, then update the table above and set `social_accounts` to available.

## Lead sources

Working now: enquiry forms, CSV import and adding by hand. Nothing else is connected.

**Meta lead ads** need a verified business, app review for `leads_retrieval`, and each company connecting its page. **Google lead forms** send leads to a webhook address with a key. **WhatsApp** needs a WhatsApp Business Platform number. Each should end in the same database steps as `submit_lead_form`, so duplicates, turns, the allowance and emails behave the same.

Until then, use an enquiry form’s link as the ad’s destination with `?utm_campaign=name` on the end.

## AI providers

1. Set the key on the **worker** only: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `LOCAL_AI_URL` for your own server. Set `LOCAL_AI_SCHEMA_MODE=json_object` if that server rejects JSON schemas. Restart the worker.
2. In Super Admin, open **AI providers**. The provider should read "Set up on the worker". Enter the model name, prices and daily budget, tick **Use this provider** and save.
3. For Claude or OpenAI, the company's administrator must also tick **Allow outside AI providers** in Settings.
4. Make a poster. The page says which provider wrote it, and **Last 30 days** shows the call and its cost.
5. Check the cost against the provider's own bill, then update the table above.

New adapters follow the payment one: an interface, a stand-in, tests with recorded responses, and a state in this table that changes only after a run with real credentials.
