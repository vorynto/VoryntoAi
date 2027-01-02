# Progress

## 2 January 2027: industry playbooks

- **Every company gets advice for its own kind of business,** under Workspace, Industry Playbook. There are sixteen kinds, and ideas that suit everyone. It works without AI and comes with every plan.
- **Each one holds** reminders to be careful with, what works, typical customers, post ideas, a campaign, a design tip, questions for enquiries, questions customers ask, and a number to watch.
- **An idea turns into work in one step:** a post, a poster, a task, or an answer in the Knowledge Base. The idea fills in the form, and the company adds its own facts.
- **Staff change all of it** in Super Admin, Industry Playbooks. Entries can be kept as drafts.
- **Typical figures need a source and its date,** or they can't be shown. None are included, because we have none we can prove.
- **AI agents that write for a company are given the “Be careful with” notes** for its kind of business.

**Not built:** example designs inside a playbook, playbooks in Tamil or Hindi, and AI agents reading the whole playbook.

**On the hosted database** since 2 January 2027. All fifty-one migrations match the tested local copy.

## 2 January 2027: sharing rules, files on tasks and mentions

- **Rules decide who gets a new lead,** under Lead CRM, Setup, Sharing rules. A rule can look at the city, what the person wants, the campaign, where the lead came from and the brand. People on a rule take turns. The first rule that fits is used, and a lead that fits none goes to whoever's turn it is.
- **They work for every way a lead arrives by itself:** enquiry forms, connections, Meta and Google leads, WhatsApp chats, and imports that are shared out. Someone chosen on a form or connection still comes first.
- **A company can try its rules** before relying on them. A lead's history names the rule that was used.
- **Tasks can hold files:** up to 20 pictures, PDFs, Word, Excel, CSV or text files of up to 4 MB. They count towards the plan's storage.
- **Typing @ and a name in a task comment tells that person,** on the site, by email and on their phone. Only people who can open the task are offered.
- **The phone app is 1.2.0:** it lists a task's files and can mention people. Files open on the website.

**Not built:** moving leads a company already has, rules by time of day or by how many leads someone holds, files from the phone app, mentions on leads.

**On the hosted database** since 2 January 2027. All fifty migrations match the tested local copy.

## 2 January 2027: appointments

- **A company makes booking pages** under Lead CRM, Appointments: what it's for, how long, opening hours, where to meet and who takes it. It shares the link on WhatsApp, Instagram, ads or a QR code.
- **A customer books a free time without an account,** then moves or cancels it with their own link and can add it to their calendar. Two people can't take the same time.
- **Every booking becomes a lead,** or joins the one with the same phone number, with the campaign it came from and the consent given.
- **The team sees what's coming,** books from a lead, moves and cancels, and says who came. Days off close the booking pages. Appointments show in the calendar.
- **Emails:** the customer gets the details and a reminder. The person taking it is told about bookings and changes, and reminded too. Automations can start from a booking, a visit, a missed visit or a cancellation.
- **The phone app lists appointments** and can mark, move and cancel them. It is version 1.1.0, and still hasn't run on a real phone.

**Not built:** booking inside the WhatsApp chat or by AI calls, reading Google or Outlook calendars, payments for a booking, SMS or WhatsApp reminders, group bookings.

**On the hosted database** since 2 January 2027. All forty-nine migrations match the tested local copy.

## 2 January 2027: the phone app

- **One app for Android and iPhone,** with the same accounts, companies, roles and plans as the website. [PHONE_APP.md](PHONE_APP.md) lists what it does.
- **It talks only to our own site,** which passes on a short list of calls. The app holds no keys, and works where supabase.co is blocked.
- **Leads, tasks and the calendar can be read without a connection.** Logging out removes the copies.
- **Alerts are built and not connected.** They cover leads, tasks, approvals, chats, ads and the plan. They need a Firebase project, and have only run against a stand-in.
- **A running ad that needs someone is now pointed out once a morning,** on the website, by email and on phones: overspending, no results, costly results, or dates that have passed. It reads the numbers the team typed in and changes no ad.
- **People can choose which notices reach their phone,** under Notifications on the website.
- **Tried on a computer, with the Android file built.** It hasn't run on a real phone yet, and the iPhone version has never been built, because that needs a Mac.

**On the hosted database** since 2 January 2027. All forty-eight migrations match the tested local copy.

**Next:** connecting Firebase and putting the app in the stores, which need accounts of yours.

## 2 January 2027: a company's own web address

- **Landing pages can open at a name the company owns**, such as offers.theirshop.com. It sits under Landing Page Builder, Your own web address.
- **A DNS record proves the name is theirs.** Only our server reads it. Whoever proves a name last has it, so a name that was sold moves on.
- **Our hosting has to accept each name.** By default staff add it in Vercel and mark it in Super Admin, Reported Pages. With an access token it can happen by itself. That path is tested against a stand-in only, never with a real token.
- **Nothing of ours opens at such an address.** No sign-in, no workspace, and no other company's pages.
- **Staff can stop an address**, and the company sees the reason.
- **It needs a plan or add-on that includes Own web addresses.** It has not been tried with a real customer name yet.

**On the hosted database** since 2 January 2027. All forty-seven migrations match the tested local copy.


## 2 January 2027: controlled autopilot

- **Autopilot plans and writes a brand's posts every week**, on the days, time and channels a person chose. It sits under Social Media, Autopilot.
- **A person approves every post unless the company says otherwise.** When autopilot may approve, posts with an offer or a listed word still wait for a person.
- **It acts with the rights of whoever switched it on**, checked at every run. It stops when they lose those rights or the plan no longer includes it.
- **Stopping is immediate.** Anyone who edits posts can do it. Approved posts that haven't gone out return to draft.
- **It needs a plan or add-on that includes Controlled AI autopilot.** It never touches ads, emails, videos or customer messages.

**On the hosted database** since 2 January 2027. All forty-six migrations match the tested local copy.

## 2 January 2027: white labelling

- **A company's own name, logo and colour** replace ours for its team, in the workspace and on emails such as invitations. It is set under Settings, Your own branding.
- **It needs a plan or add-on that includes White labelling.** Turn it on for a plan in Super Admin. If a company loses it, our branding comes back and its settings are kept.
- **What stays ours:** the sign-in page, the web address, and everything about billing.

**On the hosted database** since 2 January 2027. All forty-five migrations match the tested local copy.

## 2 January 2027: automatic posting and Facebook lead forms

- **Automatic posting:** approved posts with a date can go out by themselves on Facebook and Instagram. Our staff connect the Page, and the company switches it on. Only the approved version goes out.
- **Never twice:** if we can't tell whether a post went out, a person is asked to look. Failures say why, and the person can try again or post by hand.
- **Practice:** works today without any account. It publishes nothing and never marks a post as posted.
- **Facebook and Instagram lead forms:** leads arrive by themselves once a Page is connected.
- **Fixed:** sending a post for approval right after saving no longer says that someone else changed it.

**Not verified:** a real Page, Instagram account or lead form. See [INTEGRATIONS.md](INTEGRATIONS.md#social-publishing).

**On the hosted database** since 2 January 2027. All forty-four migrations match the tested local copy.

## 2 January 2027: WhatsApp templates

- **Templates:** messages WhatsApp approves in advance. A company writes one with blanks, sends it for approval, and then uses it from a chat or a lead.
- **They write first, or again after 24 hours.** Offers and first messages go only to people who agreed. Nobody gets more than one in 24 hours, and nothing goes out after STOP.
- **Practice:** everything can be tried without a WhatsApp account. Practising never changes a real lead.

**Not verified:** approval and sending with a real WhatsApp account. See [INTEGRATIONS.md](INTEGRATIONS.md#whatsapp).

## 2 January 2027: reported pages, a check on public forms, website errors

- **Report this page:** every landing page has the link. Staff read the reports in Super Admin, keep the page or take it down, and the company is told why. It can't go live again until staff allow it.
- **A check on public forms:** sign-up, enquiries, contact, demo and page reports. The visitor's browser does a small sum in the background. Nothing to click, no outside account.
- **Errors on the website** are listed in System Health, with email addresses, phone numbers and links taken out, and can be marked as fixed.

**On the hosted database** since 2 January 2027. All forty-two migrations match the tested local copy.

## 2 January 2027: automatic renewals, your own poster sizes, unsaved work kept safe

- **Automatic renewals:** a company approves its card or UPI once. Every charge is announced by email at least a day before, stays under the limit they approved, and can be turned off in Billing. Practice mode only.
- **Posters in any size:** typed in pixels, millimetres, centimetres, inches or feet, for a new poster or for one already made.
- **Unsaved poster changes are kept** on the same device for 14 days, and offered back.

**Not verified:** automatic renewals with Razorpay. Parts of its guide are incomplete. See [BILLING_ARCHITECTURE.md](BILLING_ARCHITECTURE.md#automatic-renewals-with-razorpay).

## 2 January 2027: reports by email, task steps, leads that arrive by themselves, page tests

- **Reports by email:** the main figures every week or month, to people in the workspace. Each person gets only the brands they can open. They start once email is connected.
- **Steps inside a task,** ticked off one by one. The next task of a repeating one starts with the same steps.
- **Lead connections:** an address and a key for a Google lead form, a company's own website, Zapier or Make. The same lead sent twice is kept once. Tests never make a lead.
- **Two versions of a landing page:** half the visitors see each. The page says which one is ahead only when chance is unlikely.

**Not verified:** a real Google Ads account. The tests send leads in the shape Google documents. See [INTEGRATIONS.md](INTEGRATIONS.md#lead-sources).

## 2 January 2027: two paths, email designs, a second sign-in step and refunds

- **Automations can take one of two paths,** such as calling ad leads in 15 minutes and everyone else the next day. Both paths join again below.
- **Six ready-made email designs** to start from. The words, offer and link are the customer's own.
- **Second sign-in step:** a code from a phone app, with recovery codes. A company can require it for everyone, and so can Vorynto for its staff.
- **Refunds and credit notes:** staff refund all or part of a payment in Finance. The customer gets an email and a credit note in Billing. Practice mode only until Razorpay is connected.

## 2 January 2027: the supplied design, first part

- **The new look is everywhere:** dark and light themes, type, icons, buttons, cards, website header and footer, and the workspace and Super Admin frame.
- **Public website:** every public page in the design, at its address. Older addresses lead to the new ones.
- **Workspace:** a new dashboard with real figures, an Add-on Marketplace and an Integrations page that says honestly what works today.
- The plan, where each page lives, and what differs from the design: [DESIGN_ROADMAP.md](DESIGN_ROADMAP.md).

**Second part, the same day:**

- **Sign-in, signup, checkout, payment and onboarding** look like the design. Onboarding is three short steps.
- **Marketing Strategy:** goal, dates, audience, message, targets and a budget shared between channels, next to what really happened.
- **Super Admin:** a new overview, and pages for Add-ons, AI Agents (each can be switched off), Global Knowledge (advice for an industry, in draft until someone publishes it), Creative Templates and System Health.

**On the hosted database** since 2 January 2027. All thirty-four migrations match the tested local copy.

- **Website CMS:** the headings, texts and search-result titles of all the new public pages can be changed in Super Admin.
- **Final check:** about 240 pages in both themes, on phone and desktop. See the roadmap.

**Next:** the features still missing from the requirements.

## 2 January 2027: bounces, spam complaints and repeating website checks (beta)

- **Bounces and complaints that arrive later** take the address off the list for good. An email stops by itself when 3 in 1,000 people mark it as spam, and its page says how many did.
- It reads Amazon SES, through Amazon SNS, and checks the signature on every notice. It was tested with notices signed by a test key, never with a real Amazon account.
- **Website checks** can repeat every week or month. Whoever turned that on is told only when something urgent is new.

**On the hosted database** since 2 January 2027. All thirty-one migrations match the tested local copy.

## 2 January 2027: follow-up emails, and leads to other systems (beta)

- **Follow-up emails:** an email can be marked “Sent by an automation”. The new automation step sends it to one lead at a time, and a starting point has two emails three days apart.
- **Who gets one:** only a lead with an address who agreed. Never twice, never after they unsubscribe, and only while the email is approved. Each one counts against the plan’s email limit when it goes out.
- **Other systems:** a step that passes a lead to an address the company gives, signed so the receiver can check it came from us. Six tries over about nine hours, a test button, and a record of what was sent.
- The email step was run against a local mail server and the other against a local test server, never a real email service or a customer’s system.

**On the hosted database** since 2 January 2027. All thirty migrations match the tested local copy.

**Not built:** moving a series when a lead replies.

## 1 January 2027: email marketing (beta)

- **People:** typed, uploaded as CSV, or taken from leads who agreed. Every address has a note of how that person agreed. Someone who unsubscribes, declines or can't receive mail is never added back.
- **Emails:** blocks to drag or move with buttons, a live preview, `{name}`, one AI draft per credit or the company's own words. Offers and links stay as typed.
- **Approval** covers the exact version. Any edit needs it again.
- **Sending:** to everyone or one group, now or later, with pause and stop. The plan's limit counts only what was sent. Nobody gets the same email twice, and it stops by itself when over 10% can't be delivered.
- **Recipients** can unsubscribe without an account, from the link or their mail program's own button.
- It was run end to end against a local mail server, never a real email service. **Nothing can be sent until one is connected,** and every screen says so. See [INTEGRATIONS.md](INTEGRATIONS.md#marketing-email).

**On the hosted database** since 2 January 2027. All twenty-nine migrations match the tested local copy.

**Not built:** each company's own sending domain, tests of two versions.

## 1 January 2027: plan a month of posts

- **Plan a month:** say what to talk about, choose the days, time, channels and language, and get one idea for each posting day, up to 31.
- **The person decides.** Change, move, skip or write any idea. Only then does each one become a dated draft, which still needs the usual approval.
- **Without AI** the ideas are the company's own words: the focus, its campaigns and events, its brand guide and saved facts. Days with nothing left to say stay empty.
- **Credits:** one for a plan a model wrote, and one for each post it writes. When credits run out, captions start from the plan's words.
- It was run with a stand-in model, never a real one.

**Not built:** pictures chosen for the posts, moving many posts at once, posting by itself.

## 1 January 2027: one poster in other sizes

- **Other sizes:** from a finished poster, tick the sizes needed. The words, pictures, colours and type carry over, and everything is placed afresh for the new shape. It uses no poster allowance. Each size needs its own approval.
- **When the original changes,** each size says so and can be made again. Its history stays.
- **Fixed, and it was live:** small poster previews left out the logo and photo, and the readability check didn't see them. Downloaded files were always right.

**Not built:** sizes you type in yourself. Text someone moved or resized by hand goes back to where the layout puts it.

## 1 January 2027: documents and lead scores

- **Facts from documents:** a person adds a PDF, Word, Excel, CSV or text file up to 20 MB, or picks one from the media library. The worker splits its words into parts. Nothing is used for answers until someone keeps it. Facts from an old price list can be removed together. It uses no AI credits.
- **Hidden cells stay out:** hidden rows, columns and sheets in Excel are not shown.
- **Lead scores:** every open lead has a score from 0 to 100, shown as Hot, Warm or Cold, with every reason and its points. The list can show the highest first. Closed leads and people who asked not to be contacted have none.

**Not built:** reading scanned pages, search by meaning, scores learned from a company's own sales.

**On the hosted database** since 1 January 2027, with voice, the support assistant and the website manager. All twenty-eight migrations, other sizes and month plans included, match the tested local copy.

## 31 December 2026: website manager and blog

**Built and tested:**
- **Blog:** posts with a category, author, picture and search text. Draft, preview, publish, archive. "Blog" appears in the menu with the first published post. None have been written.
- **Extra pages**, with a link in the menu, the footer or nowhere.
- **The words on built-in pages:** Home, About, Contact, 13 services, 15 industries, questions, footer with social links, and six legal pages.
- **Every save is a version.** Visitors see only what was published, and any of the last 20 versions can be brought back.
- **Moved addresses:** old addresses lead to new ones, by themselves when a published address changes.

**Not built:** dragging sections around, publishing at a set time, pictures inside the text, and editing the Features, AI agents and Pricing pages. See [WEBSITE_CMS.md](WEBSITE_CMS.md).

## 31 December 2026: AI support assistant

Anyone in a workspace can ask a question in Help and support, also while it is unpaid. The assistant answers from the published help articles, shows which ones, and never sees the workspace. Without AI, or when it isn't sure, it lists articles that match and offers our team, and the question goes into the ticket. It uses no customer credits. Each person gets 20 AI answers a day and each company 60 (`help_assistant` in platform settings). Super Admin, Help articles, lists what the articles didn't answer, without saying who asked. It was run with a stand-in model, never a real one.

## 31 December 2026: AI Voice Calling, practice calls only (beta)

**Built and tested:**
- **A phone assistant for each brand:** greeting, up to eight questions, closing words, English, Tamil or Hindi, call length, days and hours. It always says that it is automated.
- **Practice calls, typed in the browser:** someone calls the business, or the assistant calls a lead. The device's own voice can read the assistant's words aloud.
- **Works without AI.** The script then runs by rules, and questions are noted for the team. With AI, it answers from saved facts only, for one credit a call. It was run with a stand-in model, never a real one.
- **Calling rules in the database:** consent, the do-not-call list, 10 am to 9 pm in India, and a stop for all calls. A practice call to a lead says whether a real one would have been allowed.

**Not built:** real calls of any kind. No phone company is connected. See [KNOWN_ISSUES.md](KNOWN_ISSUES.md) and [INTEGRATIONS.md](INTEGRATIONS.md#phone-calls).

## 31 December 2026: works where supabase.co is blocked

Some Indian internet providers have blocked supabase.co. Browsers no longer need it: uploads (in 6 MB pieces that survive a dropped connection), playback and downloads go through `/files` on our own domain, and a sign-up, sign-in or reset link that won't open can be pasted into the page instead. Browser tests run these with Supabase's address blocked. The emails themselves still link to supabase.co until SMTP and our templates are set up.

## 31 December 2026: AI Video Studio (beta)

**Built and tested:**
- **From a few lines to a video:** up to twelve scenes and one minute, in four sizes. AI writes the script, or the customer's own sentences become the scenes for free. The offer, phone number and address appear exactly as typed.
- **Scene editor:** words, spoken line, photo or clip, timing, movement and order, with a preview drawn by the same code that makes the video. Also music, a voice recording, subtitles, logo and a closing card.
- **Made on the worker** with ffmpeg, as an MP4 that phones and social apps can play. A browser test makes one from start to finish.
- **Approval covers the exact file.** Only the approved file can be downloaded. Changing a scene takes the approval away.
- **Fair counting:** a video counts once, each making uses its minutes, and a failed or cancelled one costs nothing. Finished files count as storage.

**Not proven yet:** scripts from a real AI model (tried with a stand-in), and how fast videos are made on Vercel. In the worker image, held to 1 GB of memory, a 23-second video took 16 seconds and a 58-second one 43.

**Not built:** a computer voice, subtitles made from speech, AI-generated footage, changing the font or colours of one scene, video templates, and posting to social accounts.

**On the hosted database** since 31 December 2026, added by hand in the SQL Editor. All twenty-two migrations match the tested local copy, apart from Windows line endings in this one, which change nothing. No company has used it on the live site yet.

## 31 December 2026: Meta Ads and Google Ads Planning (beta, no ad account connected)

**Built and tested:**
- **Plan an ad:** what it's for, where, the daily budget and the dates. AI writes the headlines, texts and Google keywords, or the customer starts from their own words for free. Google's length limits are checked.
- **Budgets need a yes:** approving needs the right to approve and the right to change advertising budgets. Any change to the plan takes the approval away.
- **A person runs it:** steps for Meta Ads Manager or Google Ads, every line ready to copy, a tracked link, and a file for Google Ads Editor.
- **Results are typed in**, and count in Analytics too. Fixed rules then say if results cost too much, the ad is wearing out, spending is too fast or slow, or it's too early to tell.
- **Fixed for posters and posts too:** AI could turn "₹50 off" into "50% off". That is now refused.

**Not proven yet:** words from a real AI model (tried with a stand-in), and the file in Google Ads Editor.

**Not built:** connecting to Meta or Google. So no launching, pausing, reading results or changing budgets from here. Also Display, Video, Shopping and Performance Max plans, and comparing two versions of an ad. See [the steps](INTEGRATIONS.md#advertising).

**On the hosted database** since 31 December 2026. All twenty-one migrations match the tested local copy. No company has used it on the live site yet.

## 30 December 2026: AI WhatsApp Chatbot (beta, practice chats only)

**Built and tested:**
- **Shared inbox:** customer chats in one place, with who is waiting, handing a chat to someone, tags, private notes, quick replies, closing and deleting.
- **Practice chats:** someone on the team writes as the customer. Nothing is sent to WhatsApp. This works today without any outside account.
- **Three ways to answer:** people only, the assistant drafts and a person sends, or the assistant answers by itself.
- **The assistant uses saved facts only.** Any number, link or strong claim must be in the fact it names. If not, or if it is unsure, the chat goes to a person, and the customer is told. It says it is automated, and stops when a person replies.
- **WhatsApp's rules:** STOP ends all messages. Replies are possible for 24 hours after the customer's last message.
- **For real numbers, written but never run with Meta:** receiving signed messages, sending, delivery news, new customers becoming leads, counting conversations. Staff connect a number in Super Admin. Tried only with a stand-in for Meta on a test machine.

**Not proven yet:** a real WhatsApp number, and replies from a real AI model. See [the steps](INTEGRATIONS.md#whatsapp).

**Not built:** approved message templates, so nobody can be written to after 24 hours. Opening pictures and voice messages, booking appointments, automatic follow-ups, chat reports, and companies connecting their own number.

**On the hosted database** since 31 December 2026. All twenty migrations match the tested local copy. No company has used it on the live site yet.

## 30 December 2026: AI Command Center (beta)

**Built and tested:**
- **Ask in plain words:** "Make a Diwali poster and a post for Friday" becomes a plan of up to ten steps. A step can be a poster, a post, a task, a calendar entry or a website check.
- **Nothing starts without a yes:** each step can be edited or skipped, and the page shows what the plan would use and what is left. After approval, each step runs through the same rules as doing it by hand, with the rights of whoever approved. A step that can't run says why, and the others go ahead.
- **Facts:** a company saves products, prices, policies and answers. Only the ones that share words with a request are used, and the plan shows them. A fact nobody has checked for six months is marked.
- **What it can't do, it says:** ads, videos, WhatsApp, calls, email and others are named, with the module to open or a note that it isn't ready.
- **Without AI:** simple English requests still work and use no credit.

**Not proven yet:** plans from a real AI model. The AI route was run from request to plan with a stand-in model on a test machine. It needs an AI key.

**Not built:** reading websites or scanned pages into facts, search by meaning, talking back and forth about one plan, steps that depend on each other, autopilot, and steps for ads, video, messages, landing pages, leads or reports.

**On the hosted database** since 30 December 2026. All nineteen migrations match the tested local copy. No company has used it on the live site yet.

## 30 December 2026: Media library and search

**Built and tested:**
- **Media library:** each company's photos, logos, videos, sounds and PDFs in one place, with folders, tags, descriptions, filters and search. Several files can be added at once. Each upload asks what gives the company the right to use the files, and a file can carry an end date for that right. The library refuses a file the brand already has, checks that a file is what its name says, shows where a picture is used, and shows how much storage is left.
- **Search:** one box on every workspace page, also opened with Ctrl K. It finds leads, tasks, posts, posters, landing pages, files, calendar entries, brands, projects, websites, support tickets and menu pages. People find only what they are allowed to open. With 20,000 leads it takes about a third of a second.

**Not built:** earlier versions of a file, approving files, moving many files at once, own fonts and templates, small pictures for videos, using library videos in posts. Search does not look inside PDFs or ticket messages.

**On the hosted database** since 30 December 2026. All eighteen migrations match the tested local copy. Nobody has uploaded a file on the live site yet.

## 30 December 2026: SEO website check, calendar and brand guide (SEO in beta)

**Built and tested:**
- **Website check:** a company adds its own site, and the worker opens up to 100 public pages. It lists what to fix in plain words, most important first, with the pages concerned. Each fix can become a task or be hidden. The next check shows what is new and what is fixed.
- **Topics:** the company lists what customers ask for, and sees which page covers each one.
- **Calendar:** posts, tasks, lead follow-ups, and the company's own campaigns, events, meetings and deadlines on one page.
- **Brand guide:** what the brand sells, to whom, why people choose it, rules, and words to use or avoid. AI posters and captions follow it, and AI writing with a word to avoid is thrown away.

**Tried on a real website:** vorynto.com, one page, with believable results. Large real sites have not been tried.

**Not built:** Google Search Console, positions in search, Google Analytics, changing WordPress sites, checks on a schedule, competitor research, checks of how AI assistants answer. For the calendar: moving things by dragging, a list of festivals.

**On the hosted database** since 30 December 2026. All seventeen migrations match the tested local copy.

## 30 December 2026: Customer support and help centre (beta)

**Built and tested:**
- **Tickets:** anyone in a company can ask for help from their workspace, also while it is suspended or unpaid. Category, priority, a screenshot or PDF, the whole conversation, solving, reopening and a rating.
- **For staff:** a queue sorted by which reply is due first, private notes, handing a ticket to someone, and figures for late replies, first reply and ratings. Reply targets are in Super Admin, Settings. Late replies are emailed to staff once. Plans with Priority support get the shorter targets.
- **Help centre:** a public page with search and 11 first articles. Staff write, publish and remove them in Super Admin.

**Not built:** the AI support chatbot. It needs an AI key first, and the help articles are what it will answer from. Also not built: tickets by email, phone or WhatsApp, saved replies, working hours in reply targets, video tutorials.

**On the hosted database** since 30 December 2026. All sixteen migrations match the tested local copy.

## 29 December 2026: Tasks, Notifications and Marketing Automation (beta)

**Built and tested:**
- **Tasks:** a shared board, due dates, priority, repeats, comments and history, tasks on a lead, a daily reminder. Everyone with a role can see their brands' tasks. People who may only view can still work on tasks given to them.
- **Notifications:** one list on the site, with an unread count, and email. Each person chooses what they are told about and how. Approvals now tell the people who decide, and the person who asked.
- **Automations:** five things can start one (new lead, repeat enquiry, a stage, a lead nobody has contacted, a set time) and eight steps can follow. Drafts, versions that can come back, a try-out that changes nothing, and a record of every run.
- **Fixed:** someone limited to their own leads could change a lead that had no owner, if they had its id.

**Not built:** a drag-and-drop canvas, paths inside paths, approvals inside an automation, and WhatsApp or AI steps. For tasks: tasks made by AI. For notifications: phone push and WhatsApp.

**On the hosted database** since 30 December 2026. All fifteen migrations match the tested local copy.

## 29 December 2026: Advanced Analytics (beta)

**Built and tested:** one report for any dates up to a year, compared with the period before, for one brand or all. It covers leads, sales, sale value, cost per lead, landing pages, posts and posters, by channel, campaign and person. Advertising spend is typed in by hand. Every figure says whether it is measured, entered, estimated or not available. It can be printed, saved as a PDF or downloaded as a CSV.

**Not built:** figures from Meta Ads, Google Ads and Google Analytics (nothing is connected), reports on a schedule (needs email), custom dashboards, Excel files.

**On the hosted database** since 29 December 2026. All thirteen migrations match the tested local copy.

## 29 December 2026: Landing Page Builder (beta)

**Built and tested:** five starting points, nine kinds of section, an editor with a live preview, brand photos and colour, call, WhatsApp, link and enquiry buttons, page title and description, publishing with version history, taking a page offline, copies, and daily totals of views, button presses and enquiries. Enquiries become leads, with the page name as the campaign when the link has none. Plans limit how many pages are live at once.

**Not built:** sending enquiries to other systems, AI-written page copy, a separate thank-you page (the form shows its own thank-you message).

**On the hosted database** since 29 December 2026. Plans that include the module also need a number of published landing pages.

## 29 December 2026: easier plan form

**Fixed:** creating a plan or add-on no longer fails on capitals or spaces in the code. The form tidies the code, or makes one from the name when it is blank. Prices and limits can have commas and a rupee sign.

## 29 December 2026: Lead Management (beta)

**Built and tested:** one pipeline per company with stages it can change, board and list with search, lead page with history, follow-ups with email reminders, duplicates joined by phone or email, new enquiries shared out in turn or sent to a chosen person, public enquiry forms with recorded consent and campaign links, CSV import and export, reports by source, campaign and person, permanent deletion. Sales executives see only their own leads. New leads are metered.

**Leads do not arrive from Meta, Google or WhatsApp by themselves.** Link ads to an enquiry form, or import a CSV. See [INTEGRATIONS.md](INTEGRATIONS.md#lead-sources).

**Not built:** more than one pipeline, sending results back to ad platforms, an API for leads.

**On the hosted database** since 29 December 2026. All eleven migrations match the tested local copy.

## 29 December 2026: deployed to Vercel

**Decided:** the site and worker go on Vercel, at `ai.vorynto.com`. The Hostinger account has no server that can run a worker.

**Built and tested:** Vercel settings, the worker as a daemon that also runs the 5-minute schedule, large photos shrunk in the browser, streamed downloads.

**Deployed:** Vercel project `vorynto-ai` builds the site and worker from this branch on every push. The address and its certificate work.

**Live:** the site opens, and its health check passes. The first Super Admin is set. **Still needed:** plans and prices, email (`SMTP_URL`, `EMAIL_FROM`), the Pro plan, and Supabase Auth settings. The worker is running and checking in. It has no AI provider key yet, so AI text cannot be made. `/api/health` does not test `SUPABASE_SECRET_KEY`: a wrong key there still shows as healthy. See [On Vercel](DEPLOYMENT.md#on-vercel).

## 28 December 2026: hosted database

**Done:** Supabase project "Vorynto AI" (`syphgkgmmmbzkcmxlnul`, Mumbai, free plan) holds all ten migrations. Its tables, functions, access rules and reference data were compared with the tested local database and match. It has no customers, plans or prices yet.

**Fixed on the way:** ending support access that was never open could add a line to another company's activity log.

**Not done:** Auth settings, email, the two containers, the scheduler and the first Super Admin. See [DEPLOYMENT.md](DEPLOYMENT.md).

## 28 December 2026: Social Media (beta)

**Built and tested:** captions for Instagram, Facebook, LinkedIn, X and WhatsApp status from one brief, or free from the customer's own words. Editing with version history, approved posters or brand photos as the picture, month calendar and list, approvals beside posters, an email when an approved post is due, copy and mark as posted, with undo. Scheduled posts and AI credits are metered.

**People post by hand.** Vorynto does not connect to any social account and publishes nothing itself. Activation steps are in [INTEGRATIONS.md](INTEGRATIONS.md#social-publishing).

**Run with a real model:** the same small self-hosted one as posters. English was usable. Hindi was poor: some replies were nonsense or invented account names. The check refused those with invented names and used the customer's own words.

**Not built:** automatic publishing, stories, reels and carousels, results and analytics.

## 28 December 2026: AI Poster Design (beta)

**Built and tested:** brief to three editable designs, background worker, brand logo and photos, layer editor with undo and version history, approvals inbox, download as PNG, JPEG, WebP, SVG and PDF, poster quota with refunds on failure, company opt-in for outside AI, AI providers page in Super Admin with budgets and cost log.

**Run with a real model:** a small self-hosted one (Qwen 2.5 1.5B on llama.cpp), brief to finished poster in the browser. Both container images were built and passed the poster browser tests.

**Not verified:** Claude and OpenAI. Their adapters pass tests against a stand-in server but have never run with a real key.

**Not built:** AI-generated pictures, custom sizes, autosave, print colours (CMYK), emails to approvers.

**Next:** see [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

## 28 December 2026: commercial foundation

**Built and tested**
- Public site: home, features, agents, 13 services, 15 industries, live pricing, FAQ, contact, demo, legal drafts
- Sign-up, email confirmation, password reset, sign-in links
- Checkout with GST, coupons, trials, declines, sandbox payment, signed webhooks
- Automatic workspace creation with owner, 15 roles, invoice, checklist and email
- Workspace: dashboard, business profile, brands and projects, team, custom roles, usage, billing, invoices, activity log
- Upgrades, scheduled downgrades, renewals, add-ons, cancellation, grace period, read-only expiry
- Super Admin: overview, companies, assigned subscriptions, overrides, support access, plans, add-ons, coupons, finance, operations, leads, audit log, settings
- Continuous integration file and container image

**Not built:** every AI and marketing module except posters, social posts, leads and landing pages, the mobile app. **Not verified:** Razorpay, Google sign-in, deploying the site and worker, the CI workflow itself (it first runs on a pull request or on `main`).
