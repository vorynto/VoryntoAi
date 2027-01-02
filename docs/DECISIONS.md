# Decisions

| # | Decision | Why | Cost, and when to revisit |
|---|---|---|---|
| D1 | Business rules live in Postgres functions | Web, mobile and AI workers must share rules that none can skip | SQL is harder to refactor. Covered by tests |
| D2 | One Next.js app for site, workspace and admin | One session, one deployment, no duplicated components | Split admin out if it needs its own network rules |
| D3 | Shared tables with `tenant_id` and row level security | One migration serves every company | Very large customers may need their own project |
| D4 | Plan versions never change | A price edit must not alter what someone already bought | More rows |
| D5 | Customers pay each renewal themselves (extended by D124) | Works with every Indian payment method and needs no mandate | Higher churn. Add Razorpay subscriptions |
| D6 | Limits are reserved before work and consumed after | Parallel AI jobs would otherwise overspend a quota | Workers must release on failure |
| D7 | Sandbox gateway uses the real webhook path | Tests exercise the code that will take money | Must stay blocked in production |
| D8 | Email goes through an outbox table | A mail outage cannot undo a purchase | Needs the scheduler |
| D9 | Paths (`/app/company`), not subdomains | No wildcard DNS or per-tenant certificates | Revisit for white labelling |
| D10 | Staff cannot see customer work without a grant | Customers can audit who looked and why | An extra step in support |
| D11 | Unreleased modules are labelled, and their add-ons are not sold | Charging for something unusable invites refunds and complaints | Lifts itself when staff change the status |
| D12 | Expired companies become read-only | People can recover their data and come back | Storage continues to cost money |
| D13 | Shared `packages/` only when two apps need the code | Avoids layers with one user | `packages/poster` is the first: the worker and the web app both use it |
| D14 | TypeScript 6, not 7 | The lint tooling does not support 7 | Revisit when it does |
| D15 | Rate limits in Postgres | No Redis to run yet | Move when traffic justifies it |
| D16 | Jobs are a Postgres table that workers lock rows in, not Redis | The quota, job and refund change in one transaction, and there is no extra service to run | Move if the queue slows the database |
| D17 | The worker is a separate Node process, not Python | It shares the poster code and types with the web app | Add Python when a model needs to run in-process |
| D18 | Text is drawn as shaped font outlines, never painted by an image model | Prices, phone numbers and Indian scripts are always correct | No AI pictures yet |
| D19 | AI writes only the headline, supporting line, points and button | Facts the customer typed are printed as typed and cannot be altered | Less freedom for the model |
| D20 | Every provider can fail, and posters still get made from the customer's words | An AI outage must not stop the product | Those headlines are plainer. The page says which was used |
| D21 | Outside AI needs a company opt-in, a staff switch and a daily budget | Customer text leaves our servers and costs money | One more step to turn on |
| D22 | One use of the quota buys three designs. Editing is free and failures are refunded | Simple to explain | Revisit if AI costs grow |
| D23 | Versions never change, and only an approved version downloads at full size | What was approved is exactly what goes out | More rows |
| D24 | When a model declines a brief, our own next provider is tried, not the vendor's fallback feature | One order, one budget and one cost log for all vendors | Vendor fallbacks may be faster |
| D25 | People post by hand; `social_deliveries` records each channel | Platform approvals take weeks, and the calendar is useful now | Automatic publishing will write to the same table |
| D26 | Approval covers the captions and picture, not the date | Moving a post is routine. Changing what it says is not | An approver who cares about timing must watch the calendar |
| D27 | A post counts once, when it is first dated or posted | Moving or editing it is free, which is easy to explain | None yet |
| D28 | AI captions cost one AI credit, and nothing if no model wrote them. Starting from your own words is free | Nobody pays for their own text | Revisit when real costs are known |
| D29 | Only approved posters can be attached, and the post keeps that version | A later edit to the poster cannot change an approved post | People must reattach a newer version |
| D30 | An order for an add-on whose feature is in development is refused by the database | The page alone could be bypassed | Lifts itself when staff change the status |
| D31 | Vercel hosts the site and, as a daemon, the worker | One place to deploy, in Mumbai beside the database. The Hostinger account has only shared web hosting | Needs the Pro plan. Daemons are in beta; the image can move to any container host |
| D32 | The worker can run the 5-minute schedule | No extra scheduler to set up or forget | If the worker stops, so do reminders and renewals |
| D33 | Seeing everyone's leads is its own permission, `leads.view_all` | Salespeople should not see each other's customers by default | A role with only `leads.view` sees its own |
| D34 | A second enquiry from the same person joins their open lead, and is not charged. After a win or loss it is a new lead | One person, one conversation, and repeat customers still count | Two people sharing a phone number share a lead |
| D35 | Deleting a lead really deletes it, and the activity log keeps only its id | People can ask for their details to be removed | A mistaken deletion cannot be undone |
| D36 | A full allowance closes enquiry forms before the visitor types, and emails the owner once | Better than losing an enquiry after it was written | Customers must watch their allowance |
| D37 | Follow-ups live on the lead, one at a time, with no separate task list | Every lead has one clear next step | Revisit if teams ask for several |
| D38 | Landing pages have one shared address space, `/p/address`, without the company's name | An agency's client should not see the agency's name in the link | Good addresses can be taken by someone else |
| D39 | Visitors get a published copy that never changes. The draft is separate | Nobody sees half-finished work, and earlier versions can come back | One more step to publish |
| D40 | Starting points hold headings only, and customer comments need a confirmation before publishing | Example facts get published by accident, and invented reviews mislead people | A new page looks emptier |
| D41 | Live pages count towards the plan, drafts do not | People can prepare campaigns freely | None yet |
| D42 | Advertising spend can be typed in before any ad account is connected | Cost per lead is the number owners ask for, and platform approval takes weeks | Only as right as what people type |
| D43 | Spend that partly overlaps a period is split evenly by day and marked as estimated | A monthly bill still helps a weekly report | Real daily spend varies |
| D44 | The page and the CSV come from one database function, which returns only the reader’s brands | The two can never disagree, and nobody sees another brand’s totals | One large function |
| D45 | An automation is a list of steps in order, not a drawing on a canvas | Works on a phone and with a keyboard, and covers what small teams asked of it | No branches |
| D46 | Automations run inside the database, when the lead's own history is written | A lead and what follows from it are saved together, and a fault in a rule never loses the lead | Steps that call other systems will need the worker |
| D47 | What an automation does never starts another automation | Endless loops cannot happen | Rules cannot be chained |
| D48 | An automation acts with the rights of whoever turned it on, checked at every step | It can never do more than that person could | It stops when they leave |
| D49 | All notices go through one database function that applies each person's choices. Billing notices cannot be turned off | One place decides who is told what | None yet |
| D50 | Support staff can read tickets without opening the company's workspace, and see nothing else there | People write tickets to us, and asking for access first would slow every answer | Customers may paste private details into a ticket |
| D51 | Tickets work without an active subscription | People need help most when payment or access has gone wrong | Former customers can still write |
| D52 | Reply targets are shown to staff only | A time shown to customers is a promise, and the owner has not made one | Customers don't know how long to expect |
| D53 | Help articles are plain text with simple headings and lists | Nothing typed can become code on the public site | No pictures or links inside an article yet |
| D54 | A website is added by confirming the right to check it, not by proving ownership | The check only reads public pages, slowly, and obeys robots.txt. Proof would stop most owners at the first step | Someone could check a site that isn't theirs. Who confirmed it is recorded |
| D55 | The checker connects only to public addresses, checks the address it really connects to, and follows no redirect to another site | Customers choose the address, so it must never reach our own systems | Sites on unusual ports can't be checked |
| D56 | No overall score | A number out of 100 looks exact and means little | Customers may ask for one |
| D57 | Customers type their topics. We show no search volumes | We have no source for real volumes, and invented ones mislead | Needs Search Console or a paid source |
| D58 | At most one website check for each running worker | A slow website must not hold up posters and captions | Checks can queue |
| D59 | Calendar entries use the tasks permission | They are the same kind of planning, done by the same people | None yet |
| D60 | The media library extends `brand_assets` instead of adding a second files table | Posters, posts and landing pages already use those rows, and one table means one storage count and one set of rules | Pictures and other files share a table but not a storage bucket |
| D61 | Large files go from the browser straight to private storage, with a signed address for each file | Vercel refuses bodies over 4.5 MB | The browser now reaches Supabase storage. The row is created first, as the user, so permission and space are settled before the upload, and the server checks the stored file before anyone sees it |
| D62 | Search is a plain text match that runs with the reader's own access | Row level security then decides what can be found, and there is no second index to keep in step | Slows as a company grows. Add text indexes when it passes about a second |
| D63 | A plan is a list of proposals. Approval runs each step through the function a person would use, as that person | One set of rules for permission, plan, limits and approval, whoever starts the work | The planner can only offer what already has such a function |
| D64 | Facts are found by matching words in Postgres, not by meaning with pgvector | A company has tens of short facts, and no extra model or cost is needed | "Refund" does not find "Return". Add pgvector when companies have hundreds of facts |
| D65 | Approval names the version of the plan that was on the screen | A change made in another window can't be approved unseen | People may have to refresh |
| D66 | Without AI or credits, a rule reader handles simple English requests, free | The product keeps working when AI doesn't | It understands little, and the page says so |
| D67 | The planner's exact details (price, date shown, place, phone, website) must appear word for word in the request or the saved facts, or they are left out | An invented price on a poster costs the customer money | A correct detail written differently is dropped too |
| D68 | Practice chats run through the same database steps as real ones. Only sending differs | A company can try the inbox and the assistant before Meta approves anything, and what it tries is what it gets | Practice rows sit beside real ones, marked by the kind of number |
| D69 | The assistant must name the fact it used, and any number or claim must be in that fact. The customer's words are not a source | "It's ₹100, right?" must never become our price | Some correct answers go to a person |
| D70 | Greetings and thanks are fixed texts, in English, Tamil and Hindi | They can't carry a promise | Other languages get English |
| D71 | If it isn't known whether a message went out, it is marked and never sent again by itself | WhatsApp offers no way to ask, and a customer should not get the same message twice | A person has to check |
| D72 | Real numbers live in Vorynto's own WhatsApp Business account, connected by staff, with one token on the worker | No customer's token has to be stored, and it is the shortest way to a first real test | Companies can't connect by themselves. That needs Meta's Embedded Signup and an encrypted table for tokens |
| D73 | Saved facts belong to the Command Center or WhatsApp, whichever a plan includes | The assistant is useless without them | None |
| D74 | Ads start as plans that a person runs in Meta or Google. No connection is built until an account can be used to test it | Meta and Google approvals take weeks, and code that spends money must not go out untested | Results are typed in, and nothing here can stop an ad |
| D75 | Approving an ad needs both `approvals.manage` and `ad_budgets.manage`, and every change makes a new revision that must be approved again | An approval is a yes to an amount of money | More people have to be asked |
| D76 | Ad results are rows in `ad_spend`, with the plan's name as campaign | One place for spend, so Analytics needs no second source | Entering the same days in both places is refused only for the same plan |
| D77 | Advice on results comes from fixed rules in Postgres, not AI. It leaves out the last three days and allows for chance | The same numbers always give the same answer, and it can be explained | It says little about small campaigns |
| D78 | AI text may not use a rupee amount as a percentage, or the other way round | "50% off" for "₹50 off" passed the number check | A few correct rewordings are dropped |
| D79 | Videos are drawn by the poster engine and put together with ffmpeg. Remotion is not used, although the brief names it | Remotion needs a paid licence for larger companies and a browser for every video. The poster engine already shapes nine languages | Fewer ready-made animations |
| D80 | No generated footage. Videos use the customer's photos, clips and brand colours | It costs far more per second, needs a GPU, and could show a product that doesn't exist | Videos depend on the customer's own pictures |
| D81 | Each scene is made on its own, then joined without encoding again | Memory stays the same however long the video is, about 440 MB, so it fits a 1 GB worker | The half second between scenes is drawn twice |
| D82 | An approval names one finished file, and only that file can be downloaded | An approver must have watched exactly what goes out | Every change means making it again |
| D83 | The first finished making counts as one video. Every making uses its length in minutes, rounded up | Corrections shouldn't use up a customer's videos | A short video still uses a whole minute |
| D84 | One video at a time on each worker | It takes most of a machine, and posters and captions must not wait behind it | Videos queue when many are asked for |
| D85 | Browsers reach storage through `/files` on our domain, and people can paste an email link that won't open | Indian internet providers have blocked supabase.co, which stopped a real sign-up. A Supabase custom domain costs extra | Large files use the site's bandwidth, and one transfer must start answering within Vercel's two-minute limit |
| D86 | Phone calling starts with practice calls, and no phone company code until one is chosen | The script, rules and answers can be tried and corrected without cost or risk to anyone. Providers handle call audio too differently to guess at | Real calls need an adapter, speech in and out, and a server that keeps connections open |
| D87 | The script and its next step are the database's, and one AI credit covers a whole call | A call works without AI, and a model can't skip the notice that it is automated or invent an answer for the caller | Conversation is stiffer than a free-running model |
| D88 | The support assistant is free for customers and reads only published articles | People ask for help when something is wrong, often before they have paid. Reading nothing else means it can't reveal anything | It can't explain what happened in a workspace. Our team does |
| D89 | The website's original words stay in code, and the database stores only what staff change | The site can't go blank when the database is slow or not updated yet, and undoing a change is always possible | Layout and three pages still need a developer |
| D90 | Words from a document become facts only when a person keeps them. No model reads the file | A wrong price in an old brochure would otherwise reach a customer. Splitting by headings and rows costs nothing and invents nothing | Someone must read the parts, and scanned pages can't be read |
| D91 | Each document is read in its own thread with a memory and time limit | The files are untrusted, and one bad file must not stop posters and replies | A few tenths of a second for each file |
| D92 | Lead scores come from fixed rules in Postgres, with every reason shown | People trust a number they can check, and it costs nothing | The points are our judgement, not yet checked against real sales |
| D93 | Another size of a poster is laid out again from its words and pictures, not stretched, and is free. There is one of each size for a poster | Stretching gives tiny or cropped text. Nothing new is written, so charging would be unfair | Positions set by hand are lost in the new size |
| D94 | A month plan holds ideas, not captions. Captions are written after a person approves the ideas, a few seconds apart in the same queue | Reading 20 ideas is quick and 100 captions is not, and rejected ideas cost nothing. Spacing keeps one company's month from holding up others | A month takes a minute or two to write, and a full plan uses one credit a post |
| D95 | A plan names a festival only if the customer wrote it or it is on their calendar | Festival dates move every year and models get them wrong | Customers have to add festivals to the calendar. The check knows festival names in English letters only |
| D96 | Marketing email uses its own email service and worker loop, apart from sign-in and billing mail | Complaints about marketing can get a sender blocked, and nobody could then sign in | Two accounts to set up |
| D97 | An email whose outcome is unknown is marked "unsure" and never sent again | Mail can't be asked whether it arrived. A missing email is better than two | A few people may miss one after a crash |
| D98 | Pressed links are counted. Opens are not | Apple Mail and others open every email by themselves, and a hidden picture tracks people without telling them | No open rate. Scanners can still inflate link counts |
| D99 | A "stop" is stored apart from the contact and outlives it | Deleting and importing again must not undo someone's choice | The address is kept after deletion, only to block it |
| D100 | A follow-up is an approved marketing email sent by an automation step, not a separate kind of series | One place for consent, approval, unsubscribing and limits. Automations already wait, check and keep a record | A series is built from steps, so it can be changed by mistake in the middle |
| D101 | A follow-up is counted one at a time, when it goes out | Nobody knows in advance how many leads will come | A lead can arrive after the limit is used up. Its run stops and someone is told |
| D102 | A lead is read when it is sent to another system, not when the step runs, and the record holds no details | Deleting a lead must also stop its details from leaving | A late retry can carry newer details than the step saw |
| D103 | Passing a lead on may happen twice, unlike an email | The receiver can spot a repeat by its id. A lost lead is worse | The receiving system has to ignore repeats |
| D104 | Bounce news is read only from the one SNS topic in the settings, signed by Amazon's address in that topic's region | Anyone can post to a public address, and a false notice would silence customers' lists | Another email service needs its own reader |
| D105 | A repeating check tells people only about urgent problems that are new | A weekly email that says the same thing gets ignored | Smaller problems are seen only by opening the page |
| D106 | The supplied design is the look of the existing application, not a new one beside it | Every module in it already works here. Rebuilding would lose working features | Some layouts differ where real work needs more than the picture shows. They are listed in DESIGN_ROADMAP.md |
| D107 | Public pages moved to the design's addresses, and the old ones redirect for good | One set of addresses, and no broken links | The redirects have to stay |
| D108 | Workspace addresses keep the company name. `/app/crm` and the like lead there | A person can belong to several companies, and a link must open the right one | Addresses are longer than in the design |
| D109 | The payment result pages read the newest order | An address must never decide whether somebody paid | They need a sign-in |
| D110 | The design's exact colours are used until Super Admin picks another brand colour | Both the design and the brand setting stay true | A custom colour changes the accent only, not every shade |
| D111 | A strategy holds goals and a budget split. Its results are read from the marketing report | Nobody can type a good result, and one set of figures is used everywhere | Everything the brand did in those dates is counted, not only work from the strategy |
| D112 | Switching off an AI agent takes its model away, not its feature | Customers keep working with fixed rules or their own words, as when no model is connected | Results are plainer while it is off |
| D113 | Vorynto's own advice for an industry goes to writing agents only, never to assistants that reply to customers | Those assistants may say only what the company has saved | Advice about replies has to be written by each company |
| D114 | An automation is stored as one flat list, with marks where two paths start, split and join. One level only | Waiting, versions and records keep working on step numbers. Trees inside trees are hard to read and to test | Choosing between three things takes two automations or two splits in a row |
| D115 | The second sign-in step is enforced by the database before every request, not by pages | A page that forgets to check must not open an account | One small lookup for each request |
| D116 | A recovery code turns the second step off instead of skipping it once | The lost phone must stop working, and the person has to set up a new one anyway | Until they do, only the password protects them |
| D117 | A refund is finished only when the gateway says so, and our own id travels with it | A lost answer can be asked about again without paying twice | Some refunds show "Not confirmed" until someone presses Check again or the notice arrives |
| D118 | Credit notes have their own number series and add up to the invoice exactly | Tax records must match to the paisa | |
| D119 | Reports are emailed only to people in the workspace | The right to see them can be checked each time, and taken away | A client or partner needs an account, or someone forwards it |
| D120 | A lead from outside counts as agreed to contact only if the sender says how they agreed | A name in someone else's system proves nothing | Companies have to send that text, or ask the person |
| D121 | When the month's leads are used up, the sender is told to try again later | Google and most systems keep the lead and retry, so less is lost | Leads can arrive late, after an upgrade |
| D122 | A page test names a winner only after a week, 100 views each and a difference chance explains less than 1 time in 20 | Early leads are mostly luck | Small pages may never get an answer, and people still choose |
| D123 | A page test remembers a visitor's version in a cookie on that page only | The page must not change between visits | One more cookie, only while a test runs, named in the cookie policy |
| D124 | Automatic renewal uses a saved approval and our own orders, not Razorpay subscriptions | Plans, add-ons, tax and agreed prices are already worked out here, so the amount has one source | We have to send the notice before each charge and handle retries |
| D125 | Automatic charges are never above a limit the customer saw when approving | A price change must not surprise anyone | After a large upgrade they pay that renewal themselves |
| D126 | Typed poster sizes are kept as a code, such as `print_210x297`, and large prints get fewer dots per inch | No new table, and a six-foot banner doesn't need a file printers can't open | Sides can differ by up to three times, no more |
| D127 | Unsaved poster changes stay in the browser, not on the server | Saving every few seconds would fill the history and withdraw approvals | They can't be picked up on another device |
| D128 | Public forms use our own small puzzle, solved by the visitor's browser | No outside account, no cookies and nothing known about the visitor. Each answer is signed, lasts 15 minutes and works once | It makes mass sending slow and costly, but a determined sender can still pay that cost. Turnstile or hCaptcha in Supabase sign-in is stronger and needs an account |
| D129 | A page we take down stays down until we allow it, and can't be deleted meanwhile | Otherwise it could come back under the same address, and the reports would be lost | The company has to write to support |
| D130 | Website errors are kept in our own database, with email addresses, long numbers, ids and links taken out | No outside service sees customers' errors | It can't record an error that happens because the database is down. A name inside an error message would be kept |
| D131 | WhatsApp templates go to one person at a time, with their agreement, and once in 24 hours | WhatsApp's rules and ours forbid unasked bulk messages | No campaigns on WhatsApp. An automation step can come later, under the same rules |
| D132 | A template's words are fixed once it is sent for approval. Changing them means making a copy | What was approved is always what goes out | Meta would allow some edits, and we don't offer them |
| D133 | Practising on a real lead uses a separate chat that isn't linked to the lead | Practising STOP must not change what the real person agreed to | The practice chat isn't shown on the lead |
| D134 | Companies share their Page with our Meta business. We keep no customer tokens | Nothing to steal or renew for each company, and only the worker holds one key | Our staff connect each Page. Customers can't do it alone yet |
| D135 | When a Facebook post may have gone out, it is never sent again by itself | Posting twice looks worse than asking someone to look | A person has to check now and then |
| D136 | Posts dated before an account was switched on, or over six hours late, stay with people | Switching it on must not release a backlog, and a stale offer can do harm | A long stop of the worker means posting by hand |
| D137 | White labelling covers the workspace and team emails, not sign-in, the web address or billing | We are the seller, so bills must name us. Sign-in happens before we know the company | An agency's clients still see our address |
| D138 | A company's colour is lightened for dark screens and darkened for light ones until text is readable | Some brand colours can't be read on one of the two | The shade can differ a little from the brand's own |
| D139 | Autopilot covers social posts only | Ads spend money, and emails, messages and calls reach people who must have agreed. Those stay with a person | Less automatic than some customers may ask for |
| D140 | Autopilot runs as the person who switched it on, through the same functions people use | Every permission, allowance and approval rule applies without a second copy | It stops when that person leaves, until someone else switches it on |
| D141 | A post that anyone edits or moves is theirs from then on | Autopilot must not approve words or dates a person is still working on | They send it for approval themselves |
| D142 | The newest proof of a web address wins | Names are sold and lapse. Control of DNS today is the only fair test | A company that lets a name go loses it here without our help |
| D143 | Every name that isn't ours is sent to one page, `app/own`, by a rule in `next.config.ts` | Sign-in and the workspace must never open at a customer's address, where they could be used for phishing | New public parts of a landing page must be added to the rule |
| D144 | Staff add names to the hosting unless a token is set | A Vercel token can change much more than names, so it stays optional | Connecting takes as long as staff take |
| D145 | The phone app talks to our site at `/mobile`, never to Supabase | Some Indian networks block supabase.co, sign-in limits and error words stay the same as on the website, and the app holds no keys | Each request takes one more step |
| D146 | `/mobile` passes on a fixed list of calls | A new database function is no wider open than before, and nothing for administrators or files gets through | A new kind of call needs a line in `phone.ts` |
| D147 | The app sells nothing, shows no prices and has no link to buy | Both stores have their own rules for payments, and they change | People upgrade on the website |
| D148 | Chats, calls and money are never kept on the phone | Phones get lost | Those screens need a connection |
| D149 | Alerts stop when the sign-in on that phone ends, checked in the database before each one is sent | Signing out without a connection, or a changed password, must not leave alerts arriving | None |
| D150 | An alert is one sentence without phone numbers, notes or messages | Google and Apple carry it, and a locked screen shows it | People open the app for the rest |
| D151 | Alerts are addressed by Firebase installation ID, not the older registration token | Google has deprecated the token | Needs a recent Firebase library |
| D152 | The site sends alerts, not the worker | It already sends emails right after each action, and alerts are as light | Notices the worker makes wait up to five minutes |
| D153 | Appointments belong to Lead CRM and need no plan feature of their own | A booking is a lead with a time. A second switch would only confuse | They can't be sold separately |
| D154 | The database works out free times, and checks again under a lock when someone books | Two customers pressing at once must not get the same time | Bookings for one company happen one after another |
| D155 | A customer's link is the only key to their appointment, and the team can't read it | No account is needed, and staff can't act as the customer | Whoever has the link can move or cancel |
| D156 | A person is busy for every page and brand at once | They can't be in two places | Our calendar doesn't know about their Google or Outlook calendar |
| D157 | A customer is emailed only when they gave an address and the appointment was booked by them, or the team chose to tell them | These are messages about their own booking, not marketing | Others have to be called |
| D158 | The first sharing rule that fits decides, in an order the company sets | One clear answer, which can be tried and explained. Weighing rules against each other can't be | A rule low in the list may never be reached |
| D159 | A person chosen on a form or connection comes before the rules | Someone chose them for exactly those leads | To use rules there, that choice has to be cleared |
| D160 | Rules match whole words, in any capitals | "Salem" shouldn't match part of another name | Other spellings have to be listed |
| D161 | Task files pass through our server and are at most 4 MB | Each one is checked before it is kept, and our hosting takes no larger requests | Bigger files belong in the media library |
| D162 | Only people who can open a task can be mentioned on it | A mention carries the words of the comment | Others need access to the brand first |
| D163 | Playbooks are general advice and come with every plan | They help a new company start, and cost nothing to show | They can't be sold as an extra |
| D164 | A playbook shows no figures without a source and a date | Invented benchmarks would mislead | The figures part stays empty until staff add some |
| D165 | An idea only fills in a form. Nothing is made until the person presses the button | Ideas are not facts about the company | One more step |
