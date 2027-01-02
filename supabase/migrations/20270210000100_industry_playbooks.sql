-- Playbooks: ready advice for each kind of business. Written by staff, read by every company, and the same whether AI is connected or not.
create table public.playbook_items (
  id uuid primary key default gen_random_uuid(),
  category text not null default '' check (length(category) <= 80), -- empty means every business. Otherwise as in tenants.business_category
  kind text not null check (kind in ('strategy','persona','content','campaign','creative','lead','question','measure','benchmark','compliance')),
  title text not null check (length(title) between 1 and 160),
  body text not null default '' check (length(body) <= 1000),
  source text not null default '' check (length(source) <= 300),
  source_date date,
  is_published boolean not null default false,
  sort_order int not null default 100 check (sort_order between 1 and 999),
  version int not null default 1,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_published or body <> ''),
  -- Nobody sees a figure without being told where it came from and when.
  constraint playbook_benchmark_source check (not is_published or kind <> 'benchmark' or (source <> '' and source_date is not null))
);
create index playbook_items_category_idx on public.playbook_items (category, kind, sort_order);
create index playbook_items_updated_by_idx on public.playbook_items (updated_by) where updated_by is not null;
create trigger playbook_items_touch before update on public.playbook_items for each row execute function app.touch_updated_at();

create function public.admin_save_playbook(p_id uuid, p_version int, p_data jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.playbook_items; v public.playbook_items;
begin
  perform app.require_platform('knowledge.manage');
  v.category := trim(coalesce(p_data ->> 'category', '')); v.kind := p_data ->> 'kind'; v.title := trim(coalesce(p_data ->> 'title', '')); v.body := trim(replace(coalesce(p_data ->> 'body', ''), E'\r', ''));
  v.source := trim(coalesce(p_data ->> 'source', '')); v.source_date := nullif(p_data ->> 'source_date', '')::date; v.is_published := coalesce((p_data ->> 'published')::boolean, false); v.sort_order := coalesce((p_data ->> 'sort')::int, 100);
  if length(v.title) not between 1 and 160 or length(v.body) > 1000 or length(v.source) > 300 or (v.is_published and v.body = '') or v.sort_order not between 1 and 999
    or coalesce(v.kind, '') not in ('strategy','persona','content','campaign','creative','lead','question','measure','benchmark','compliance') then raise exception 'PLAYBOOK_REQUIRED'; end if;
  if v.source_date > current_date or (v.is_published and v.kind = 'benchmark' and (v.source = '' or v.source_date is null)) then raise exception 'PLAYBOOK_SOURCE'; end if;
  if p_id is null then
    insert into public.playbook_items (category, kind, title, body, source, source_date, is_published, sort_order, updated_by) values (v.category, v.kind, v.title, v.body, v.source, v.source_date, v.is_published, v.sort_order, auth.uid()) returning * into r;
  else
    select * into r from public.playbook_items where id = p_id for update; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if r.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
    update public.playbook_items set category = v.category, kind = v.kind, title = v.title, body = v.body, source = v.source, source_date = v.source_date, is_published = v.is_published, sort_order = v.sort_order, version = version + 1, updated_by = auth.uid() where id = r.id;
  end if;
  perform app.audit(null, 'playbook.saved', 'playbook_item', r.id::text, jsonb_build_object('title', v.title, 'published', v.is_published), 'platform_staff');
  return r.id;
end $$;
create function public.admin_delete_playbook(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform app.require_platform('knowledge.manage');
  delete from public.playbook_items where id = p_id returning title into v; if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.audit(null, 'playbook.deleted', 'playbook_item', p_id::text, jsonb_build_object('title', v), 'platform_staff');
end $$;

/* What an AI agent is told: up to six notes from Global Knowledge, and up to three of the care notes for this kind of business. */
create or replace function app.guidance_for(p_category text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', g.title, 'text', g.body) order by g.part, g.category = '', g.sort_order, g.title), '[]') from (
    (select 1 part, category, sort_order, title, body from public.platform_guidance where is_published and category in ('', coalesce(p_category, '')) order by category = '', sort_order, title limit 6)
    union all (select 2, category, sort_order, title, body from public.playbook_items where is_published and kind = 'compliance' and category <> '' and category = p_category order by sort_order, title limit 3)) g
$$;

do $$ declare f record; begin
  alter table public.playbook_items enable row level security;
  revoke all on public.playbook_items from anon, authenticated;
  grant all on public.playbook_items to service_role;
  grant select on public.playbook_items to authenticated;
  for f in select oid::regprocedure sig from pg_proc where pronamespace = 'public'::regnamespace and proname in ('admin_save_playbook','admin_delete_playbook') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;
create policy playbook_items_read on public.playbook_items for select to authenticated using (is_published or (select app.platform_can('knowledge.manage')));

-- General advice to start from. It has no figures, and staff can change every line.
do $seed$
declare l text; v text[]; c text := ''; n int := 0;
begin
  foreach l in array string_to_array($t$#
strategy|Choose one goal for three months|More enquiries, more repeat orders or more visits. One goal makes every other choice easier.
strategy|Answer first, then advertise|Ads bring more questions. Make sure someone replies within minutes before you pay for more of them.
content|Show a real person from your team|A short hello with what they do. People trust faces more than logos.
content|Answer the question you heard most this week|Use the customer’s own words as the heading.
content|Thank a customer, with their permission|What they needed and what you did, in two lines.
campaign|Ask old enquiries once more|Choose people who asked but didn’t buy and agreed to hear from you. Send one helpful message, not a series.
creative|One message, one picture, one action|If the design needs two headings, make two designs.
measure|Cost for each serious enquiry|Money spent divided by the enquiries your team would call again. Cheap enquiries that never answer are expensive.
compliance|Only message people who agreed|Keep a note of when and how they agreed, and stop the day they ask.
#Real estate
strategy|Market each project by itself|Keep its own page, pictures, budget and enquiries, so you can see which project needs help.
strategy|Sell the site visit, not the flat|Few people buy from an ad. Aim every post and call at getting them to visit.
persona|First-time buyer|Worried about the loan, the monthly payment and delays. Wants the total cost and the possession date in writing.
persona|Investor in another city|Can’t visit easily. Wants papers, location facts and video calls.
content|What the price includes|List parking, registration, maintenance and taxes, and what is extra.
content|Ten minutes around the project|Film the school, hospital, bus stop and market with real travel times.
content|This month’s construction progress|The same corner photographed every month.
content|Papers to check before you book|A simple list any buyer can save.
campaign|Site-visit weekend|Posters and ads from Monday, calls on Thursday and Friday, a reminder on the day, and a call the next day.
creative|Price band, place and size on one design|Three facts in large type over one honest photo. Mark drawings as drawings.
lead|What is your budget, and is a loan approved?|Separates people ready to visit from people still looking.
lead|When do you want to move in?|Within three months needs a call today. Next year needs a monthly update.
question|What is the total price, with everything?|
question|When will I get possession?|
question|Which banks give loans for this project?|
measure|Cost for each site visit|Money spent divided by visits that happened. It tells you more than cost for each enquiry.
compliance|Registration number and promises|Show the RERA registration number and avoid promising returns.
#Healthcare
strategy|Give each speciality its own page|Patients search for a problem or a doctor, not for your hospital’s name.
strategy|Make booking the easiest thing to do|Put the number, hours and booking link on everything you publish.
persona|Adult booking for a parent|Compares two or three places at night. Wants the doctor’s experience, the fee and the waiting time.
persona|Patient due for a check-up|Knows you already. Needs a reminder more than an ad.
content|When to see a doctor|Plain signs for one common problem, checked by your doctor.
content|How to prepare for a test|What to eat, what to bring and how long it takes.
content|Meet the doctor|Training, languages and clinic days in under a minute.
content|What to do while you wait for help|First steps only, approved by a clinician.
campaign|Health-check month|One package, clear about what is included, with fixed days and a booking page.
creative|Calm colours and one clear line|No frightening pictures. The doctor’s name and the booking number in large type.
lead|Is this for you or someone else?|Tells you who will decide and who to call back.
lead|Is it urgent?|Urgent cases should be told to call or come in, not wait for a message.
question|What is the consultation fee?|
question|Do you accept my insurance?|
question|Can I see the doctor today?|
measure|Appointments kept|Visits that happened out of those booked. Reminders should move this first.
compliance|Claims and patient details|No guaranteed outcomes, and patient details stay out of marketing content.
#Dental clinic
strategy|Win the streets around you|Most patients come from nearby. Keep hours, photos and replies to reviews current.
strategy|Bring patients back on time|A six-month reminder costs less than finding a new patient.
persona|Parent of a young child|Wants a gentle dentist, short waits and a slot after school.
persona|Adult thinking about aligners|Has wanted them for years. Wants the cost, the time and to know if it shows.
content|What really happens in a root canal|Step by step, in calm words.
content|Brushing mistakes|One mistake in each post, with a quick demonstration.
content|Aligners or braces?|Who each one suits, without pushing either.
content|Your child’s first visit|What you will do and how to prepare them.
campaign|Quiet weekday slots|Offer a check-up on the two slowest days, to people nearby and past patients who agreed to hear from you.
creative|Bright, clean and close|Lots of white space and one smile, used with written permission.
lead|Are you in pain now?|Pain gets a slot today. Everything else can be planned.
lead|When was your last check-up?|Helps you plan the right length of visit.
question|How much does a cleaning cost?|
question|Will it hurt?|
question|Can I pay in parts?|
measure|Patients who come back within a year|The clearest sign that reminders work.
compliance|Before-and-after photos|Before-and-after photos need written patient consent.
#Fitness and gym
strategy|Sell the first visit|A free or low-cost trial turns more people than a discount on a year.
strategy|Keep the members you have|Call anyone who hasn’t come for two weeks. It’s cheaper than an ad.
persona|Beginner who feels shy|Worried about being watched. Wants a friendly start and someone to show the machines.
persona|Lapsed member|Liked it, then got busy. Needs an easy way back without questions.
content|One exercise, done properly|Show the common mistake, then the fix.
content|A quiet hour at the gym|Show shy beginners when to come.
content|A member’s first month|What changed in their routine, in their words and with permission.
content|Ten minutes at home|For days people can’t come in.
campaign|Seven-day trial pass|A page to book the first visit, a hello from the trainer, and a call on day six.
creative|Real members, real room|Your own photos do better than perfect models. Ask first.
lead|What do you want to change?|The answer chooses the trainer and the plan.
lead|What time of day suits you?|Check you have space at that hour before you promise it.
question|What are the fees and what is included?|
question|Is there a women’s batch or trainer?|
question|Can I pause my membership?|
measure|Trials that become members|If visits are fine but few join, the problem is after the visit, not the ads.
compliance|Results|Avoid promising specific weight-loss results.
#Salon and beauty
strategy|Fill the slow days first|Put offers on the days with empty chairs, never on Saturday.
strategy|Book the next visit before they leave|Then remind them the day before.
persona|Bride and her family|Plans months ahead and compares trials, packages and travel.
persona|Regular every month|Wants the same stylist and a quick way to book.
content|A change in fifteen seconds|Start with the finished look, then how you did it. Ask permission.
content|How long it takes and how long it lasts|For one service, honestly.
content|Caring for it at home|Three tips after colour, a facial or nails.
content|Meet your stylist|What they love doing and which days they work.
campaign|Festival bookings|Open slots three weeks before, post the last few left, and send reminders.
creative|Hands, hair and light|One close picture by the window, with the service and price.
lead|What is the occasion, and when?|A date turns a question into a booking.
lead|Have you had this done before?|Tells you if a patch test or longer slot is needed.
question|What does it cost for my hair length?|
question|Do I need to book?|
question|Do you come home for bridal make-up?|
measure|Empty chair hours each week|Every campaign should make this smaller.
compliance|Client photos|Get client permission before posting their photos.
#Restaurant
strategy|Make quiet days worth a visit|One special for Tuesday or Wednesday, repeated every week until people know it.
strategy|Be right where people search|Hours, menu, photos and the phone number must match everywhere.
persona|Family on a weekend|Wants space, a menu for children and a short wait.
persona|Office group at lunch|Wants a fixed price, quick service and one bill.
content|Today’s special, before eleven|One dish, its price and how long it lasts.
content|From the kitchen|Ten seconds of the sizzle, the pour or the fold.
content|The story of one dish|Where the recipe came from.
content|How many does it serve?|Show the plate next to a hand.
campaign|Festival menu|Show the menu two weeks before, take bookings, and post the last tables.
creative|One plate, close and warm|Fill the picture with food. Keep the price easy to read.
lead|How many people, and when?|Enough to hold a table or quote for a party.
lead|Any allergies, or vegetarian only?|Ask every time you take a party order.
question|Do you take table bookings?|
question|Is there parking?|
question|Do you deliver to my area?|
measure|Covers on your two slowest days|Judge the weekly special by this alone.
compliance|Food labels|Mark vegetarian and allergen details accurately.
#Education
strategy|Plan backwards from admission dates|Start three months before. Parents decide slowly and then all at once.
strategy|Reply the same hour|Families ask several places. The first helpful answer is remembered.
persona|Parent of a school leaver|Worried about fees, safety and jobs afterwards. Wants to talk to a person.
persona|Working learner|Wants evenings, online classes and proof the course is useful.
content|A day in the class|From arriving to leaving, in thirty seconds.
content|Fees explained|What is included, what isn’t, and how to pay in parts.
content|Ask the teacher|One real question answered each week.
content|How to choose between two courses|Be fair, even if one isn’t yours.
campaign|Open day|A page to register, a reminder the day before, and a call within two days of the visit.
creative|Students doing, not posing|A project, a lab or a debate. Get permission, and a parent’s for children.
lead|Which course, and for which year?|Sends the enquiry to the right counsellor.
lead|Who will decide with you?|Invite them to the same call.
question|What are the fees and instalments?|
question|Is the course recognised, and by whom?|
question|What do students do afterwards?|
measure|Enquiries that visit|Visits out of enquiries, for each course.
compliance|Placement and ranking claims|Placement and ranking claims need evidence you can show.
#E-commerce
strategy|Test pictures before budgets|Try three pictures with a small budget. Spend more only on the one that sells.
strategy|Earn the second order|Delivery news, a thank-you and a useful tip do more than another discount.
persona|First-time visitor from an ad|Doesn’t know you. Wants proof, the delivery date and easy returns.
persona|Happy buyer|Would buy again if reminded at the right time.
content|Packing an order|Show the care you take.
content|Size and scale|The product in a hand, on a person or in a room.
content|Three ways to use it|One product, three quick scenes.
content|A question from the reviews|Answer it openly, even if it’s a complaint.
campaign|Sale days|Tell past buyers first, then everyone. Check stock every evening.
creative|The product in the first second|No logo opening. Show it being used at once.
lead|Is it for you or a gift?|Helps with size, packing and the delivery date.
lead|Where should it be delivered?|Check you deliver there before talking about price.
question|When will it arrive?|
question|How do returns work?|
question|Can I pay on delivery?|
measure|Profit for each order, after ads|Selling more at a loss isn’t growth.
compliance|Discounts|Displayed discounts must match the real previous price.
#Manufacturing
strategy|Publish what engineers search for|Sizes, grades, tolerances and standards, as text and not only inside a PDF.
strategy|Stay in touch for the whole decision|It can take months. One useful message a month is enough.
persona|Purchase manager|Compares price, delivery and terms. Needs papers quickly.
persona|Design engineer|Wants drawings, samples and a straight technical answer.
content|How it’s made|One machine and one step, with the reason for it.
content|Which grade for which job|A simple guide for choosing.
content|How you check quality|The test, the tool and the record.
content|Problem and fix|A common failure and how to prevent it.
campaign|Trade fair|Book meetings before, collect requests at the stand, and call everyone within a week.
creative|The part and its numbers|A clean photo with three key specifications.
lead|What quantity, and how often?|Separates a sample from a contract.
lead|Do you have a drawing or specification?|Lets you quote properly the first time.
question|What is the smallest order?|
question|How long is delivery?|
question|Which certificates do you hold?|
measure|Time from request to quote|Faster quotes win more orders, and you control this yourself.
compliance|Certificates|Certifications shown must be current.
#Technology
strategy|Talk about the problem, not the product|People search for what hurts. Start there and show the product later.
strategy|Agree what a good enquiry is|Marketing and sales should use the same three questions.
persona|Owner without a technical team|Wants it to work, and someone to call when it doesn’t.
persona|IT head|Asks about security, connections and what happens to the data.
content|Two-minute walkthrough|One job, from start to finish, on a real screen.
content|What changed this month|Useful changes in plain words.
content|A mistake we see often|And how to avoid it, without selling.
content|The questions security teams ask|Answered in full.
campaign|Live demonstration|One topic and one hour. Send the recording to everyone who registered.
creative|One screen, one result|Zoom in on the part that matters. No stock pictures of handshakes.
lead|What do you use today?|Shows what has to be moved and who will object.
lead|How many people will use it?|Decides the plan and the help they need.
question|What does it cost for my team?|
question|Where is our data kept?|
question|How long does it take to start?|
measure|Enquiries that become a demonstration|For each channel, not only in total.
compliance|Comparisons|Comparisons with competitors must be accurate and dated.
#Travel and tourism
strategy|Start before the season|Families plan two to three months ahead. Publish then, not during the holidays.
strategy|Be the one who answers at night|People plan trips after dinner. Have answers ready.
persona|Family with children and parents|Wants easy travel, clean rooms and no surprises.
persona|Couple on a first trip together|Wants photos, privacy and help with planning.
content|Three days in one place|A plan anyone can save.
content|What the trip really costs|Travel, food, tickets and tips.
content|The best month to go|And which month to avoid, honestly.
content|What to pack|For one place and one season.
campaign|Early booking for the holidays|Fixed dates, limited places, and a clear last day.
creative|One view and one price|Add “from” only if that price can really be booked.
lead|Which dates, and are they fixed?|Flexible dates give you more to offer.
lead|How many adults and children, and what ages?|Needed for rooms and tickets.
question|What is included, and what isn’t?|
question|What if I have to cancel?|
question|Do you help with visas?|
measure|Quotes that become bookings|If it falls, call to ask why before cutting the price.
compliance|What is excluded|State what is excluded, such as visas and taxes.
#Professional services
strategy|Be known for one thing first|Choose the service you do best and explain it better than anyone.
strategy|Turn answers into articles|Each question a client asks is a page others will search for.
persona|Business owner with a deadline|Needs help now. Wants the fee, the time and the papers needed.
persona|Someone recommended by a client|Already trusts you. Make the next step easy.
content|Dates to remember this month|Checked against the official source on the day you post.
content|Papers to bring|For one common service.
content|A mistake that costs money|And how to put it right.
content|What happens in the first meeting|So nobody is nervous.
campaign|Deadline reminder|Start six weeks before, with a list to prepare and a link to book.
creative|Plain and easy to read|One useful sentence in large type, and your name.
lead|What do you need, and by when?|Tells you if you can help in time.
lead|Have you worked with someone on this before?|Shows what has been done and what went wrong.
question|What are your fees?|
question|How long will it take?|
question|Can we meet online?|
measure|Consultations that become clients|For each way people found you.
compliance|Limits on advertising|Some professions restrict advertising. Set your own rules and the reviewer applies them.
#Retail
strategy|Give people a reason to come this week|New stock, a demonstration or help choosing. Not only a discount.
strategy|Same brand, local details|One design for all shops, with each shop’s own address, hours and number.
persona|Regular from nearby|Knows you. Wants to hear what’s new before others.
persona|Gift buyer in a hurry|Wants help choosing and quick packing.
content|Just arrived|Three new things, filmed on the shelf.
content|Help me choose|Two products side by side, and who each suits.
content|Our shop in the morning|Show the place and the people.
content|Gifts within a budget|Five ideas you have in stock.
campaign|Weekend in the shop|Post on Wednesday, message regulars who agreed on Friday, and share photos on Sunday.
creative|Product, price and address|In that order. Keep everything else small.
lead|What are you looking for, and for when?|Check stock before they travel.
lead|Which of our shops is nearest?|Sends the question to the right team.
question|Is it in stock?|
question|Can you keep one for me?|
question|Can I exchange it?|
measure|Customers who come again within three months|Ask for a number at the till, with permission, to see it.
compliance|Contests and draws|Contest and lottery promotions have legal limits.
#Automotive
strategy|Sell the test drive|Everything you publish should lead to booking one.
strategy|Look after owners|Service reminders bring steady work and the next sale.
persona|First car buyer|Worried about the monthly payment, mileage and being pushed.
persona|Owner thinking of changing|Wants to know what the old car is worth.
content|Walk around one model|Space, controls and boot, in one minute.
content|What it costs to run|Fuel, service and insurance, with your assumptions shown.
content|Which model for which family|By seats, parking and driving.
content|Look after it in the rain|A short list from your workshop.
campaign|Test-drive week|Book by call, chat or form. Confirm the evening before and call the next day.
creative|The car and the real price|Say if it’s ex-showroom or on-road, next to the number.
lead|When do you plan to buy?|This month needs a call today.
lead|Do you have a car to exchange?|Have someone ready to value it at the visit.
question|What is the on-road price?|
question|What is the waiting time?|
question|What are the loan options?|
measure|Test drives that happen|Out of those booked. Confirm the evening before to raise it.
compliance|Prices|Show on-road or ex-showroom price clearly.
#Financial services
strategy|Teach first|People buy from someone who explained it well. Keep the product for later.
strategy|Build approval into the plan|Leave days for compliance to check, or good ideas will miss their date.
persona|Young earner starting to save|Finds the words confusing. Wants small, safe first steps.
persona|Parent planning for a child|Wants to understand the risk and talk to someone.
content|One term in plain words|No product in the same post.
content|Questions to ask before you sign|Useful whoever they choose.
content|How to spot a fraud call|People share this to protect their family.
content|Papers you will need|For one application.
campaign|Free guidance sessions|Small groups, one topic, and no selling in the room.
creative|Clear words, with the warning easy to read|Never hide the disclaimer in tiny type.
lead|What is this money for, and by when?|Decides what is suitable, before any product is named.
lead|May we call you, and when?|Record the answer.
question|What are all the charges?|
question|What is the risk?|
question|Can I take my money out early?|
measure|Enquiries that agreed to a call|Count only those with permission on record.
compliance|Advertising rules|SEBI, RBI and IRDAI advertising rules may apply. Your compliance officer has the final say.
#Marketing agency
strategy|Choose the clients you help best|One or two industries let you reuse what you learn.
strategy|Market yourself every week|Treat your own brand as a client, with a calendar and a deadline.
persona|Owner let down by an agency before|Wants clear reports, one contact and no long contract.
persona|Marketing manager with too much work|Needs speed and work that is right the first time.
content|Before and after one design|What you changed and why.
content|How we plan a month|Show the calendar, not the client.
content|A result we can prove|With the client’s permission, the dates and where the number came from.
content|What a small budget can do|Be honest about the limits.
campaign|Free review of a page or profile|Five a week. Give three useful points, then offer a call.
creative|Your own work, full size|Let one piece fill the picture.
lead|What have you tried, and what happened?|Shows what they expect and what to avoid.
lead|What is your monthly budget, including ads?|Ask early and kindly.
question|What do you charge each month?|
question|Who owns the designs and accounts?|
question|How will you report results?|
measure|Clients who stay a year|Keeping one is easier than finding one.
compliance|Client approval|Publish for a client only after they approve it in writing.$t$, E'\n') loop
    if l = '' then continue; end if;
    if left(l, 1) = '#' then c := substr(l, 2); n := 0; continue; end if;
    v := string_to_array(l, '|'); n := n + 1;
    if cardinality(v) <> 3 then raise exception 'seed: %', l; end if;
    insert into public.playbook_items (category, kind, title, body, sort_order, is_published)
      values (c, v[1], v[2], coalesce(nullif(v[3], ''), 'Customers often ask this. Write your own answer once, and your team and assistants can use it.'), n * 10, true);
  end loop;
end $seed$;
