# Known issues

## Before launch

- **The phone app has never run on a real phone,** and the iPhone version has never been built. Try every screen on both before it goes in the stores.
- **Phone alerts have only run against a stand-in for Firebase.** Follow [PHONE_APP.md](PHONE_APP.md#turn-on-alerts).
- **The app shows our name and colours,** also to companies with their own branding. Alerts carry the company's name.

- **Only the Command Center, posters, videos, social posts, leads, landing pages, analytics, automations, the SEO website check, WhatsApp practice chats, practice phone calls and ad planning work, and all are in beta.** Plans include modules that are still in development and can be bought with a notice. Decide whether to sell now.
- **Claude and OpenAI have never been run with a real key.** Follow [INTEGRATIONS.md](INTEGRATIONS.md#ai-providers).
- **WhatsApp has never been run with a real number.** Only practice chats and practice templates work. Follow [INTEGRATIONS.md](INTEGRATIONS.md#whatsapp).
- **AI Voice Calling makes no real calls.** There is no phone company, speech recognition, recording, transfer to a person, retry, call budget or minute counting yet. Calling minutes stay unreleased, so nobody can buy them. The module's add-on can be bought once you price it, so price it as practice only or keep it off sale.
- **"Don't call again" in a practice call changes nothing outside it.** A real call must add the number to the do-not-call list. That comes with the phone connection.
- **A Tamil and a Hindi speaker should check the phone assistant's fixed phrases**, and the words that end a call or ask for a person.
- **The support assistant is only as good as the help articles,** and nobody has reviewed all of those yet. It has never run with a real model. Without AI, only questions in English find articles.
- **The time a video takes on Vercel hasn't been measured.** The worker has 1 GB of memory there and a one-minute video was made within that in a test. If videos fail or are slow, give the worker more memory in `apps/web/vercel.json`.
- **Videos have no computer voice.** Customers record the script themselves. Subtitles show for the whole scene and aren't matched to the recording.
- **Sign-up, sign-in and reset emails link to supabase.co, which some Indian providers block.** Supabase doesn't let a new free project change its emails until it has its own SMTP. Until then people paste the link. The fix is SMTP plus the templates in `supabase/templates`.
- **Google sign-in would also pass through supabase.co.** It is off. Turning it on needs a Supabase custom domain first.
- **No advertising account is connected.** Ads are planned here and run by hand. The Google Ads Editor file has never been imported. Follow [INTEGRATIONS.md](INTEGRATIONS.md#advertising).
- **A native speaker should check the assistant’s fixed Tamil and Hindi greetings**, and its replies in every language.
- **Automatic posting has never run with Meta.** Only practice works until our business is approved. LinkedIn, X and WhatsApp status stay manual. See [social publishing](INTEGRATIONS.md#social-publishing).
- **Do not use the small test model for Indian languages.** Its Hindi captions were often nonsense, and the copy check cannot judge meaning. Compare larger models first.
- **A native speaker should check posters and captions in each Indian language.** Script shaping is tested, wording is not.
- **Razorpay has never been run against a real account.**
- **Automatic renewals have only run in practice mode,** and Razorpay's guides leave gaps. Keep `RAZORPAY_AUTOPAY` off until the [checks](BILLING_ARCHITECTURE.md#automatic-renewals-with-razorpay) pass. The terms page needs a line about them, written or approved by a lawyer.
- **Refunds have only run in practice mode.** The Razorpay part is tested against its published guide, not a real account. Confirm the refund notices (`refund.processed`, `refund.failed`) and a small refund with real keys. A refund doesn't stop a plan: suspend the company for that. An accountant should check the credit note.
- **Legal pages are drafts**, and GST treatment needs an accountant.
- **Prices in `seed.sql` are examples.**
- **Super Admin accounts should turn on the second sign-in step before launch,** then require it in Settings. Someone who loses both their phone and recovery codes can only be helped from the Supabase dashboard. There is one app for each person, and no text-message codes.
- **Public forms have our own check, not a full CAPTCHA.** The browser solves a small puzzle before the form is sent, so sending thousands is slow and costly. It doesn't prove a person is there. The sign-up address of Supabase itself can still be called directly, because its key is public: turn on CAPTCHA protection in Supabase before launch. The forms now need JavaScript.

- **Landing pages are public pages on our own domain.** Nobody reviews them before they go live. Visitors can report one, and staff can take it down in Super Admin, Reported Pages. Someone has to look at the reports.
- **Companies' own web addresses have not been tried with a real name.** Try one of ours first. Vercel's free plan also limits how many names a project can have. We don't check again later that the records are still there: if they go, the address just stops answering.

## Accepted for now

- The assistant looks for facts that share words with the question. When none do, for example in another language, it is offered the 15 newest facts.
- The check on replies covers numbers, links and strong claims. It can't judge every sentence, so start with "Assistant drafts".
- STOP is recognised as a message of its own, in English, Tamil and Hindi. "Please stop writing to me" goes to the assistant or a person.
- Everyone with the WhatsApp permission sees all chats of their brands, also those given to a colleague.
- A chat shows its latest 200 messages, and refreshes every five seconds for ten minutes.
- Pictures, voice messages and documents from customers are shown only as a line of text.
- Deleting a lead keeps the chat. Delete the chat as well when a customer asks to be forgotten.

- Command Center plans show who asked and what for to everyone who may use it for that brand.
- Scanned documents, and files using old non-Unicode Indian fonts, can't be read. Older DOC and XLS files must be saved again as DOCX and XLSX.
- Tables in a PDF keep their rows, but not the names of their columns. Excel and CSV files keep both.
- Lead score points have not been checked against real sales.
- Facts match by word. A fact called "Return policy" is not found by "refund".
- Without AI, the Command Center reads simple English only. The page says so.
- At most five pieces of work run at once for a company. A plan with more posters and posts starts five, and the rest wait for a second press.
- A plan's posts are checked for time when it is approved. If their time has passed, that step asks for a new one.

- The website check reads what a page sends before its scripts run. Sites built entirely with scripts show few words, and the check says so.
- Page speed is measured once, from our server. It is not what a visitor in another place sees.
- A topic counts as covered when its words are on the page. That does not mean the page answers it well.
- Some websites turn away automatic visitors. The check then says so and gives no result.
- The calendar shows up to 1,000 items of each kind for a month, and says when there are more.

- Published website changes can take up to five minutes to reach visitors if the server's cache isn't cleared. Normally they show at once.
- The industry playbooks were written by us and not checked by someone from each trade. Their legal reminders are general.
- Website pictures that are no longer used stay in storage.
- Support reply targets count every hour, including nights and holidays.
- A ticket shows its first 500 messages. Staff lists show 100 tickets for each view.
- Files attached to tickets and tasks are not scanned for viruses. Apart from pictures, they always download, and never open inside the site.
- A file on a repeating task stays with that task. The next one starts without it.
- Deleting a company leaves its ticket and task files in private storage, as with brand pictures.

- While `APP_ENV` is not `production`, search engines are kept off the whole site, including landing pages that ask to be listed.
- After a page goes offline, its pictures can stay in caches for up to an hour.
- Page views are counted by a script, once per browser tab. Ad blockers lower the count, and someone could raise it on purpose, up to the hourly limit per connection.
- Moving to a smaller plan does not take pages offline. No new ones can go live until the company is under its limit.

- A phone number without a country code is taken to be Indian. Foreign numbers need a plus sign and the code.
- Anyone can type someone else’s number into an enquiry form. That can only add a line to an open lead and fill its empty fields. It never replaces details or undoes "asked not to be contacted".
- A salesperson who adds a person already held by a colleague is told so, but not who has them.
- Lead reports count leads by the day they arrived, so a lead won today counts in the month it came in. Analytics counts the sale on the day it was won, so the two pages can show different numbers of sales.
- Analytics uses the day a lead last changed stage as the day it was won. Moving a won lead out and back in moves the sale to the new day.
- Stopping an ad plan here doesn't stop the ad. The page says so.
- A running ad plan can't be edited. Make a copy and have it approved.
- Ad results are what people type. Nothing checks them against Meta or Google.
- Spend and leads are matched by campaign name. A different spelling makes two rows.
- Library files are not scanned for viruses. Only the company's own team can open them.
- Someone who may view videos can save an unapproved one from the player in their browser. The download button gives the approved file only.
- The link that plays or downloads a library video, sound or PDF works for up to an hour, also for someone it is passed on to.
- Photos added before the media library have no fingerprint, so adding the same one again is not noticed.
- An end date on the right to use a file shows a warning. It does not take the file out of posters or pages.
- An export holds the newest 20,000 leads.
- Waits and timed automations can run up to 5 minutes late. A timed automation missed for more than two hours is skipped that day.
- An automation acts with the rights of whoever turned it on. If they leave or lose access, its runs fail and someone else has to turn it on again.
- A run that fails partway is not repeated. The steps it finished stay done.
- Deleting a lead deletes its automation runs and notifications. Its tasks stay, without the link, so check task titles for the person’s name.
- The unread count updates about once a minute while the page is open.

- The worker runs on Vercel daemons, which are in public beta. The same image runs on any container host.
- On Vercel the site and worker share one set of variables, so the site’s server can see AI keys. It never reads them, and browsers never receive them.
- Numbers written as words ("fifty percent") are not caught by the copy check. Digits in Latin and Indian scripts are.
- "Posted" means a person said so, or Meta accepted the post. Vorynto does not check later whether it is still there.
- Autopilot needs the background worker, which has no server yet. Without AI it writes from the brand guide and leaves days without an idea to a person.
- If a weekly plan fails, autopilot skips that week and tells the person who switched it on.
- White labelling doesn't change the sign-in page, the list of workspaces, the web address or the small tab icon.
- Instagram refuses tall pictures such as stories. Those are posted by hand.
- Due reminders go out when the scheduler runs, so up to 5 minutes late, and only to whoever set the date.
- The calendar uses India time for everyone.
- X captions over 280 characters get a warning but are allowed, because paid X accounts can post longer ones.

- The copy check blocks invented numbers, links and a list of strong claims. It cannot catch every untrue adjective: a small model wrote "sustainable" unprompted. Approval by a person is the safeguard.
- The daily AI budget is checked when a job starts, so jobs already running can go slightly over it.
- PDFs are 300 dpi RGB images. Text in them can't be selected, and a press that needs CMYK must convert them.
- Exports run inside the web app, two at a time per server. A3 takes 2 to 5 seconds.
- **Facebook and Instagram lead forms have never been run with Meta.** See the same page.
- **Google lead forms have never been run with a real Google Ads account.** Follow [INTEGRATIONS.md](INTEGRATIONS.md#lead-sources).
- A page test's visitors are counted once per browser tab, so someone who comes back later counts again. Both versions are counted the same way.
- Reports by email start when `SMTP_URL` is set. Ones that came due before that go out once, for the latest week or month.
- Approvers are not emailed. They see a count beside Approvals.
- Changes must be saved by hand. Leaving with unsaved work shows a warning.
- Fonts are a fixed set of three styles. Companies cannot upload their own.
- Subscriptions assigned by staff create no invoice.
- Only INR and Indian tax are supported.
- The content security policy allows inline scripts, because Next.js needs nonces to avoid them.
- Rate limiting trusts the proxy's `X-Forwarded-For`, and lets requests through if the database is unreachable.
- After `supabase db reset` run directly, a local build can serve old plan ids for up to 5 minutes. `pnpm db:reset` clears that cache.
- Admin lists stop at 100 rows, except companies and the audit log, which have pages.
- Bounces and spam complaints are read from Amazon SES only. Another email service needs a reader like `apps/web/src/lib/email-feedback.ts` before real sending.
- A company whose emails were paused for complaints can press Continue or write a new one. Watch the first senders by hand.
- If the person who turned on a repeating website check leaves, the checks go on but nobody is told about problems.
- One worker sends marketing emails one after another for all companies. At 5 a second, 50,000 emails take about 3 hours.
- A series of follow-up emails doesn't stop when a lead replies. Staff have to record the contact, and the series needs the step “Only carry on if nobody has contacted them”.
- Leads passed to another system can arrive twice or out of order. A system that is down for more than about nine hours misses them, and there is no “send again” button.
- Website errors are listed in System Health, without an alert. An error that happens because the database is down can't be kept.
- Booking emails and reminders wait until the email service is set up. Until then a customer has only the page they see after booking, and the team sees bookings in the app.
- A booking page doesn't know about appointments kept in Google or Outlook calendars. Add days off by hand.
