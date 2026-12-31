# Testing

| Suite | Command | Covers |
|---|---|---|
| Unit (215) | `pnpm test` | What the support assistant may say, What the phone assistant may say, Video scenes fitting in every size and language, a small video really made with ffmpeg, Ad limits, keywords, advice in words and the Editor file, What the WhatsApp assistant may say, sending and receiving with a stand-in for Meta, Reading a request into a plan, what a planner may not invent, Library file types, The website check and which addresses it may open, Words for every notification, Gateway signatures, Razorpay mapping, environment rules, redirects, email escaping, poster layout, Indian scripts, file types, copy checks, AI adapters and fallback, editor undo, captions, calendar dates, CSV and amounts, page addresses and links, report periods and sums |
| Database (277) | `pnpm test:db` | Help questions: who sees them, answers only from articles, Practice calls with and without AI, who may be called, Videos: approval of the exact file, what each making uses, whose files, Ad plans: who may approve money, results and advice, WhatsApp: handover, STOP, the 24-hour rule, who sees a chat, no double sending, Facts, plans and their approval, Media library, search, Website checks, calendar, Tasks, who is notified, automations, Isolation, privilege escalation, payments under concurrency, invoices, GST, quotas, lifecycle, job queue, poster and post approvals, scheduling, deliveries, reminders, who sees which lead, duplicates, turns, import, enquiry forms, landing page contents, publishing and limits, report counting and advertising spend |
| Browser (74) | `pnpm test:e2e` | A help question that becomes a ticket, A practice call from greeting to answers, calling rules, A video from brief to download, An ad from plan to approval to results, A practice chat, handing over to a person, a signed WhatsApp message and its reply, A sentence to a plan to finished work, Library uploads to real storage, search, A website checked, fixed and checked again, the calendar, the brand guide, A task from one person to another, an automation from draft to live and back, Purchase, decline, trial, invitation, roles, Super Admin, suspension, webhooks, every public page, posters from brief to download, posts from brief to posted, leads from enquiry to report, landing pages from draft to enquiry, reports from spend to CSV |

Browser tests need `pnpm db:start`, `pnpm env:local` and `pnpm build` first. They and the database tests create data and refuse to run against anything but localhost.

The browser tests start their own worker, without AI keys, so they never spend money. **Never run the database tests while a worker or the browser tests are running:** they share one job queue and will take each other's jobs.

Read local email at http://127.0.0.1:25424.

Not covered: real Razorpay, real Claude or OpenAI, load, automated accessibility checks, Safari and Firefox, renewals and add-on purchases through the browser (their rules are covered in the database suite).

The database tests queue hundreds of emails, sent 25 at a time. If the browser tests start straight after, one that waits for an email can time out behind them. Start them once `email_outbox` has nothing pending.
