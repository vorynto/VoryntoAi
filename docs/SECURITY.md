# Security

## Controls in place

| Risk | Control | Tested in |
|---|---|---|
| One company reads another's data | Row level security on every public table | `isolation.test.ts` |
| Someone raises their own access | Roles change only through functions that refuse permissions the caller lacks | `isolation.test.ts` |
| New function is exposed by accident | Functions are closed by default; a test compares the callable list | `isolation.test.ts` |
| Staff browse customer work | Brands and projects need a time-limited, reasoned grant the customer can see | `isolation.test.ts`, `commerce.spec.ts` |
| Forged payment | HMAC on the raw body, amount and currency checked | `payments.test.ts`, `commerce.spec.ts` |
| Replayed payment | Unique event and payment ids | `billing.test.ts` |
| A surprise or double automatic charge | Approved limit, notice a day before, one open charge per company, claimed before sending | `autopay.test.ts`, `commerce.spec.ts` |
| Test payments in production | The app will not start | `lib.test.ts` |
| Open redirect | Same-site paths only | `lib.test.ts` |
| Script in customer text sent by email | HTML escaping, single-line subjects | `lib.test.ts` |
| Someone is emailed without consent, or after saying stop | The database adds nobody without a consent note, keeps a stop list that imports can't undo, and checks it before each message | `supabase/tests/email.test.ts` |
| Code or extra headers in a marketing email | Everything typed is escaped, links must be http or https, subjects are one line. The preview frame can't run scripts | `packages/poster/test/email.test.ts` |
| A webhook address used to reach our own network | Only https, no passwords or ports in the address. The worker checks the real address at the moment it connects, doesn't follow redirects, and never shows the answer | `apps/worker/test/webhook.test.ts` |
| False news that someone's address is dead | Amazon's signature, our own topic, and a certificate only from Amazon's address | `email-feedback.test.ts` |
| Lead details sent out by someone who may not export them | Connecting a system and the step both need the right to export leads, checked again at every run. The signing key is shown only on request, and that is logged | `supabase/tests/follow-ups.test.ts` |
| False leads sent in from outside | Each connection has a random key. Only its fingerprint is stored. A wrong key and a wrong address get the same answer, and calls are limited by the hour | `lead-sources.test.ts`, `next-steps.spec.ts` |
| A report emailed to someone who may no longer see it | The right to open it is checked again for each person before each email | `report-mails.test.ts` |
| Abuse of sign-up, checkout, contact | Rate limits stored in Postgres | Not tested |
| Another company's designs, posts or files | Row level security, and every file route loads the row as the user first | `isolation.test.ts`, `posters.spec.ts`, `social.spec.ts` |
| Harmful upload | File contents are checked and the picture is re-encoded, which drops hidden data. SVG is refused | `posters.spec.ts` |
| Harmful large file | It goes to private storage under a name we choose. The server then checks its size and first bytes, and deletes it if they don't fit. No virus scan | `media.spec.ts` |
| Text in a request or a saved fact tries to give the AI orders | The planner only returns a list from fixed kinds of step. A person approves it, and every step is checked again with that person's rights | `command.test.ts` |
| Forged WhatsApp message | HMAC on the raw body. Without the secret the address does not exist. Repeats are ignored by message id | `whatsapp.spec.ts`, `whatsapp.test.ts` |
| A customer’s message tries to give the assistant orders | It has no tools. A reply must match a schema and name a saved fact that holds its numbers. Otherwise a person answers | `apps/worker/test/whatsapp.test.ts` |
| A caller’s words try to give the phone assistant orders, or someone is called who shouldn’t be | It has no tools and can’t change its script. `app.call_blockers` checks consent, hours, the do-not-call list and the stop | `voice.test.ts`, `apps/worker/test/call.test.ts` |
| Search shows another company's data | The search runs with the reader's own access, so row level security applies to every result | `media.test.ts`, `isolation.test.ts` |
| Text in a brief that tries to instruct the model | The model has no tools, its reply must match a schema, and a check rejects invented numbers and links | `worker.test.ts` |
| Company text sent to an outside AI | Off until the company turns it on | `posters.test.ts` |
| Unapproved poster leaves the platform | Export function refuses anything but the approved version | `posters.test.ts`, `posters.spec.ts` |
| Unapproved post is marked as posted | The delivery function refuses it | `social.test.ts`, `social.spec.ts` |
| Runaway AI cost | Plan quota, daily budget per provider | `posters.test.ts` |
| Email scanners using up links | Confirmation needs a button press | `commerce.spec.ts` |

Also: content security policy, HSTS, no framing, HTTP-only cookies, and invitation tokens wiped after sending.

## Rules

- `SUPABASE_SECRET_KEY` is used only in `serviceClient()` and the worker. Never import it into a client component.
- AI keys live in the worker's environment, never in the database or the web app.
- Platform staff are appointed with `pnpm admin:grant`, which needs direct database access.
- `WHATSAPP_TOKEN` is used only by the worker. It covers numbers in Vorynto’s own account.
- `META_TOKEN` is used only by the worker. It reaches every Page shared with our Meta business, so each post and lead is tied to the Page staff connected for that company. Page keys stay in memory for ten minutes.
- `MARKETING_SMTP_URL` is used only by the worker.
- Advertising, telephony and customers’ own WhatsApp tokens must be encrypted in their own server-only table when those modules arrive.

## Second sign-in step

Codes come from an authenticator app, through Supabase Auth. `public.second_step_gate()` runs before every request to the database API and refuses anyone who has set up a second step and not passed it. A company, or Vorynto for its staff, can require it: `app.is_member()` and `app.platform_can()` then say no without it. Recovery codes are stored as hashes, work once, and turn the second step off. The gate is set on the `authenticator` role (`pgrst.db_pre_request`), so restoring to a new project needs that line of `20270126000100_second_step.sql` again.

## Known gaps

No full CAPTCHA (public forms use a signed browser puzzle that works once), and the content policy still allows inline scripts. No outside penetration test has been done. Details in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Company permission matrix

Defaults copied into each new company. Every role can also see and edit tasks, except Client / Viewer, who can only see them. Owners hold everything, and can edit roles or add their own.

| Role | Permissions |
|---|---|
| Company Administrator | All |
| Digital Marketing Manager | All except billing, roles, managing members, settings and activity log |
| Team Leader | Projects, see invitations, agents, approvals, creative, video, draft social, view everyone’s leads, view analytics |
| Graphic Designer | Agents, creative view and edit, view social |
| Video Editor | Agents, view creative, edit video, view social |
| Content Writer | Agents, view creative, draft social, view SEO |
| Social Media Manager | Agents, creative, draft and publish social, view analytics |
| Meta Ads Specialist | Agents, view creative, manage Meta Ads, view analytics and everyone’s leads |
| Google Ads Specialist | Agents, manage Google Ads, view analytics and everyone’s leads |
| SEO Specialist | Agents, manage SEO, view analytics |
| Sales Manager | Everyone’s leads: edit, assign, import, export, delete, set up. WhatsApp, calls, view analytics |
| Sales Executive | View and edit their own leads, WhatsApp, view calls |
| Customer Support Executive | View everyone’s leads, WhatsApp, view calls |
| Finance Executive | Billing, usage, view analytics |
| Client / Viewer | View creative, social, ads, SEO and analytics |

Enquiry forms are the one place strangers write to a company’s data. They reach a single server-only function, which cleans every field, needs consent, and never says whether the person was already known. Enquiries from landing pages go through the same function.

Landing page contents are plain text. The database keeps only known fields, allows only `http` and `https` links, and accepts only pictures and forms of the same brand. A picture is public only while a live page shows it.

The website check opens addresses that customers type. It resolves the name itself, refuses private, local and reserved addresses, connects to the address it checked, follows no redirect to another site, and limits time and size. What it reads is treated as data.

A finished video is served only after row level security has shown the person its row. ffmpeg reads customers' files with one fixed format each, no network, no secrets in its environment and a time limit.

No ads role can change budgets by default (`ad_budgets.manage`). An ad plan can't be approved without that right, and any change to its money, dates or words needs a new approval. No advertising token is stored, because no account is connected.

The phone app reaches the database only through `/mobile` on the site, which allows a fixed list of calls and adds its own key. Row level security and the functions' own checks apply as they do on the website. Sign-in has the same limits. The sign-in is kept in the phone's protected storage, and Android backups are off.

Phone alerts are queued in two server-only tables. Before each one is sent, the database checks that the person is still signed in on that phone, still in the company, and has passed the second step where the company asks for it.

## Platform permission matrix

| Role | Companies | Support access | Plans | Finance | Operations | Leads | Audit | Settings | Website |
|---|---|---|---|---|---|---|---|---|---|
| Super Admin | Manage | Yes | Manage | Yes | Yes | Yes | Yes | Yes | Publish |
| Platform Admin | Manage | Yes | Manage | Yes | Yes | Yes | Yes | Yes | Publish |
| Finance Admin | View | No | Manage | Yes | Yes | No | No | No | No |
| Content Admin | No | No | No | No | No | Yes | No | Yes | Publish |
| Support Executive | View | Yes | No | No | No | Yes | No | No | No |
| AI Infrastructure Admin | No | No | No | No | No | No | Yes | No | No |

## Uploaded documents

Files are checked by their first bytes and read in a separate thread with no environment variables, a 400 MB memory limit and a 90 second limit. Unpacked Office files over 60 MB are refused. Nothing in a file is run. Only people who may edit the brand see the parts, and only parts they keep reach an assistant.
