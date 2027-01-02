# Integrations

| Integration | State | Needed to activate |
|---|---|---|
| Supabase Postgres and Auth | Built, tested locally | A hosted project |
| SMTP | Built, tested with a local mail catcher | A mail provider, SPF, DKIM and DMARC |
| Sandbox gateway | Sandbox | Nothing |
| Razorpay | Adapter written, never run against Razorpay | [Steps](BILLING_ARCHITECTURE.md#razorpay-going-live) |
| Google sign-in | Written, hidden, never run | OAuth client in Supabase Auth, then `NEXT_PUBLIC_GOOGLE_AUTH=true` |
| Facebook and Instagram publishing | Written from Meta’s documentation, tested against a stand-in, never run with Meta. Practice works | [Steps](#social-publishing) |
| Meta Ads | Not connected. Plans are run by hand | [Steps](#advertising) |
| Google Ads | Not connected. Plans are run by hand. The Google Ads Editor file is untested | [Steps](#advertising) |
| Search Console, Analytics, Business Profile | Planned | OAuth verification |
| WhatsApp Business Platform | Written from Meta’s documentation, tested against a stand-in, never run with Meta | [Steps](#whatsapp) |
| LinkedIn and X publishing | Not built. People post by hand | [Steps](#social-publishing) |
| YouTube | Planned | App review |
| Telephony (Exotel, Twilio, Plivo) | Planned. Practice calls only | Account and Indian calling compliance |
| Self-hosted AI (OpenAI-compatible) | Built, run with a real small model on llama.cpp | [Steps](#ai-providers) |
| Anthropic Claude | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |
| OpenAI | Adapter written, tested against a stand-in, never run with a key | [Steps](#ai-providers) |

Meta, Google Ads and WhatsApp approvals can take weeks. Apply before the code is needed.

## Social publishing

**Facebook Pages and Instagram** are built from Meta's documentation and tested against a stand-in. They have never run with Meta. Practice works today without an account.

1. **Apply.** Verify the business with Meta, create an app, and request review for `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic` and `instagram_content_publish`. For lead forms, also `leads_retrieval`, `pages_manage_metadata` and `pages_manage_ads`. Names change, so check Meta's current list.
2. **Create a system user** in our Meta business, and a token for it. Set it as `META_TOKEN` for the **worker** and restart it. No customer's token or password is ever asked for.
3. **The company shares its Page** and its Instagram professional account with our Meta business as a partner. Give the system user access to both.
4. **Connect it** in Super Admin: open the company, open access to its details, then "Connect a Facebook Page" with the ids from Meta Business settings.
5. **The company switches it on** under Social media, Automatic posting.
6. **Check with our own test Page first:**
   - Words alone, then a picture. Does the caption appear under the picture? Meta's guide doesn't show the name of that field. We send `message`.
   - Instagram with a square poster. Does the link open the post?
   - Take the Page's access away. The post should say that it is no longer shared.
7. Then change both entries to `works` in `apps/web/src/lib/content/integrations.ts`, update the table above, and decide about `social_accounts` in the plans.

**LinkedIn and X** are not built. LinkedIn needs access to post for organisations (`w_organization_social`), X a paid developer plan (`tweet.write`). They would be new channels beside the two in `apps/worker/src/meta.ts`. **WhatsApp status** has no official way that we know of.

## Marketing email

Built and tested against a local mail server only. Any service that speaks SMTP fits. Amazon SES is recommended for price, with Brevo and Resend as alternatives.

1. Open an account used for marketing mail only, never the one in `SMTP_URL`.
2. Add a subdomain such as `news.vorynto.com` and create the DNS records the service shows: SPF, DKIM and a DMARC record (`v=DMARC1; p=none; rua=mailto:…` to start). Gmail and Yahoo refuse bulk mail without them.
3. On SES, ask to leave the sandbox and say that every address has recorded consent.
4. Give the **worker** `MARKETING_SMTP_URL`, `MARKETING_EMAIL_FROM` and `MARKETING_EMAILS_PER_SECOND`. Within a minute the "not connected" notes go away.
5. **Before any customer uses it,** connect bounces and complaints, or SES will suspend the account:
   - In Amazon SNS, in the same region, create a standard topic. Put its ARN in `EMAIL_EVENTS_TOPIC` on the **website** and deploy.
   - Add an HTTPS subscription to `https://ai.vorynto.com/api/email-events`. It confirms itself.
   - In SES, make a configuration set that sends Bounce and Complaint events to the topic, and make it the default for the sending domain.
   - Send to `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com` through the product. The first should turn to "Can't receive mail", the second to "Asked to stop". If not, check that SES passes on the `X-Vorynto-Message` header.
6. Send a test to Gmail, Outlook and Yahoo. Check that it isn't in spam, that "show original" says PASS three times, and that the mail program's own unsubscribe button works. Then set `email_sends` to available in a migration.

Customers' names appear as the sender, on Vorynto's domain. Their own domains come later.

## Lead sources

Working now: enquiry forms, CSV import, adding by hand, and any website or system that can send a web request. Companies set that up themselves under Leads, Connections.

**Google lead forms** are built but have never run with a real Google Ads account. To check:

1. Under Leads, Connections, add a Google lead form. Copy its address and key.
2. In Google Ads, open a campaign's lead form and its webhook settings. Paste both.
3. Press Google's button for sending test data. Connections should say “Test arrived”.
4. Fill in the form once from a phone. A lead should appear within a minute, with every answer.
5. Then change “Google lead forms” to `works` in `apps/web/src/lib/content/integrations.ts`.

**Facebook and Instagram lead forms** are built and have never run with Meta. To check, after [connecting a Page](#social-publishing):

1. Set `META_APP_SECRET` and `META_VERIFY_TOKEN` (any long random text) for the **site**, and deploy.
2. In the Meta app, add the address `https://ai.vorynto.com/api/meta` for Pages, with the same verify token, and subscribe to `leadgen`.
3. Subscribe the Page to the app (`POST /{page}/subscribed_apps` with `leadgen`). Meta's guide didn't list that value when this was written.
4. Under Leads, Connections, add "Facebook and Instagram lead forms" for the brand.
5. Send a lead from Meta's Lead Ads Testing Tool. It should appear within a minute, with every answer.

**WhatsApp** customers become leads by themselves once a real number is [connected](#whatsapp).

Until a Page is connected, Zapier or Make can send Meta leads to a connection, or use an enquiry form’s link as the ad’s destination with `?utm_campaign=name` on the end.

## Advertising

Planning needs none of this. To test the Editor file, import it into Google Ads Editor and check the campaign before posting it. Then remove the warning on the plan page.

To connect accounts later:

1. **Meta:** verify the business, create an app with the Marketing API, and request `ads_read` and `ads_management` through app review. Full access also needs a record of successful calls, so start with your own ad account.
2. **Google:** open a Google Ads manager account, apply for a developer token, and create an OAuth client. Start with a test account.
3. Store each company's token encrypted, in its own server-only table.
4. Read results first. Compare them with the accounts for a few weeks before writing any code that changes a budget.
5. Then set `meta_ad_accounts` and `google_ad_accounts` to beta in Super Admin settings.

## WhatsApp

Practice chats need none of this. For a real number:

1. In Meta Business settings, verify the business. Create an app with WhatsApp added, and a WhatsApp Business account. Add a payment method there, because Meta charges for some messages.
2. Add and verify the phone number. It can't also be used in the ordinary WhatsApp app unless Meta offers that for it.
3. Create a system user with `whatsapp_business_messaging` and `whatsapp_business_management`, and a token for it. Set it as `WHATSAPP_TOKEN` for the worker, and restart the worker. On Vercel, the site and worker share their variables.
4. Set `WHATSAPP_APP_SECRET` (the app's secret) and `WHATSAPP_VERIFY_TOKEN` (any long random text) for the site.
5. In the Meta app, set the webhook address to `https://ai.vorynto.com/api/whatsapp` with the same verify token, and subscribe to `messages`, `message_template_status_update` and `template_category_update`.
6. In Super Admin, open the company, open support access, and use **Connect a WhatsApp number** with the two ids from WhatsApp Manager.
7. Write to the number from your own phone. Check that the chat appears, a reply arrives, STOP works, and delivery shows. Then update the table above, and set `whatsapp_numbers` and `whatsapp_conversations` to beta in Super Admin settings.

8. Send a template for approval from **Templates**. Check that it appears in WhatsApp Manager, that the decision arrives here, and that sending it to your own phone works. Tap STOP on an offer and check that the chat says so.

Templates were written from Meta's documentation and tested against a stand-in. Two details couldn't be confirmed there: the limits on the words put in a blank, and the most blanks allowed. We keep to 200 characters without line breaks, and five blanks.

The worker calls version 27.0 of Meta's API. Meta retires old versions, so check it once a year. Customers can hide their phone number. They are then known by Meta's own id.

Still to build: templates and their approval, media, and companies connecting their own number (Embedded Signup, which needs Meta's app review).

## Phone calls

Practice calls need none of this. No code for a phone company exists yet, because the right shape depends on which one is chosen. For real calls:

1. Choose a provider that is licensed for the calls you want in India (Exotel, Twilio and Plivo are candidates). Ask each about streaming call audio, recording, transfers, Indian numbers and price per minute.
2. Ask the provider, and a lawyer, what registration, number series, consent, do-not-disturb checks and recording notices apply to automated calls. Get this in writing before calling anyone.
3. Choose speech recognition and a computer voice, and listen to both in Tamil, Hindi and Indian English.
4. Build the adapter in `apps/worker`. It must ask `app.call_blockers` before every outgoing call, add "don't call again" to `voice_blocks`, stop when `voice_stops` has a row, and reserve and use `calling_minutes`. Audio needs a connection that stays open, which the worker on Vercel doesn't have, so it needs its own server.
5. Keep provider tokens encrypted in their own server-only table. Check the signature of every webhook.
6. Call your own phones first. Then update the table above, and set `calling_minutes` to beta.

## AI providers

1. Set the key on the **worker** only: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `LOCAL_AI_URL` for your own server. Set `LOCAL_AI_SCHEMA_MODE=json_object` if that server rejects JSON schemas. Restart the worker.
2. In Super Admin, open **AI providers**. The provider should read "Set up on the worker". Enter the model name, prices and daily budget, tick **Use this provider** and save.
3. For Claude or OpenAI, the company's administrator must also tick **Allow outside AI providers** in Settings.
4. Make a poster. The page says which provider wrote it, and **Last 30 days** shows the call and its cost.
5. Check the cost against the provider's own bill, then update the table above.

New adapters follow the payment one: an interface, a stand-in, tests with recorded responses, and a state in this table that changes only after a run with real credentials.

## Alerts on phones

Firebase Cloud Messaging, sent by the **site** (`apps/web/src/lib/firebase.ts`). State: written from Google's documentation and tested with a stand-in, never with a real project. The steps are in [PHONE_APP.md](PHONE_APP.md#turn-on-alerts).

## Companies' own web addresses for landing pages

Works without any key. Staff do the last step by hand:

1. The company adds a TXT and a CNAME record, then presses Check my records.
2. Staff get an email. In Vercel, open the website's project, then Settings, Domains, and add the name.
3. Once Vercel shows it as valid, press "I've added it to our hosting" in Super Admin, Reported Pages.

If Vercel shows a different CNAME target for our project, set it as `PAGES_TARGET` for the **site** and deploy.

To skip steps 2 and 3, set `HOSTING_TOKEN` (a Vercel access token limited to our team), `HOSTING_PROJECT` and `HOSTING_TEAM` (their ids) for the **site**. This has been tested against a stand-in only. Try it with a name of ours before telling customers.
