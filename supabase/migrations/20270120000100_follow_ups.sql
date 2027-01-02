-- Two more automation steps: send a lead one approved email, and pass a lead on to another system.
-- A follow-up email is an ordinary marketing email marked "sent by an automation". It stays approved, and goes to one lead at a time.

alter table public.emails add column follow_up boolean not null default false;
alter table public.email_messages add column reservation_id uuid; -- set when one message is counted on its own

create table public.webhooks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  url text not null check (length(url) <= 500 and url ~ '^https://[^\s<>"@]{3,}$'),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'), -- signs what we send, so the receiver knows it is from us
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create trigger webhooks_lock_tenant before update on public.webhooks for each row execute function app.lock_tenant_id();
create table public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  webhook_id uuid not null,
  automation_id uuid references public.automations (id) on delete set null,
  lead_id uuid,                           -- null: a test. The lead's details are read when it is sent, never copied here.
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  attempts int not null default 0,
  send_after timestamptz not null default now(),
  code int,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  foreign key (tenant_id, webhook_id) references public.webhooks (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index webhook_deliveries_due_idx on public.webhook_deliveries (send_after) where status in ('queued','sending');
create index webhook_deliveries_list_idx on public.webhook_deliveries (webhook_id, created_at desc);
create trigger webhook_deliveries_lock_tenant before update on public.webhook_deliveries for each row execute function app.lock_tenant_id();

-- ---------------------------------------------------------------- follow-up emails
create function app.email_in_use(p_email uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.emails e join public.automations a on a.tenant_id = e.tenant_id and a.is_on join public.automation_versions v on v.id = a.live_version_id
    where e.id = p_email and v.steps @> jsonb_build_array(jsonb_build_object('type', 'email', 'email', p_email)))
$$;
/* A message that is counted on its own is counted when it went out, or may have. Otherwise it is given back. */
create function app.settle_email_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sent' or new.error = 'unsure' then perform public.consume_usage(new.reservation_id, null); else perform public.release_usage(new.reservation_id); end if;
  return null;
end $$;
create trigger email_messages_settle after update of status on public.email_messages for each row
  when (new.reservation_id is not null and old.status is distinct from new.status and new.status in ('sent','failed','bounced','skipped')) execute function app.settle_email_message();

/* Whether an automation sends it. Changing that changes what was approved, so it needs approval again. */
create function public.set_email_use(p_email uuid, p_expected uuid, p_follow_up boolean) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email);
begin
  if p_follow_up is null or e.status not in ('draft','in_review','changes_requested','approved') or exists (select 1 from public.email_messages where email_id = e.id and not is_test) then raise exception 'EMAIL_CLOSED'; end if;
  if e.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  if e.follow_up = p_follow_up then return; end if;
  if e.follow_up and app.email_in_use(e.id) then raise exception 'EMAIL_IN_USE'; end if;
  perform app.withdraw_email_approval(e.id);
  update public.emails set follow_up = p_follow_up, audience = '', status = 'draft', revision = gen_random_uuid() where id = e.id;
  perform app.audit(e.tenant_id, 'email.changed', 'email', e.id::text, jsonb_build_object('name', e.name, 'follow_up', p_follow_up));
end $$;
create or replace function public.control_email(p_email uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email);
begin
  if p_action in ('cancel','delete') and e.follow_up and app.email_in_use(e.id) then raise exception 'EMAIL_IN_USE'; end if;
  if p_action = 'pause' and e.status = 'sending' or p_action = 'pause' and e.status = 'approved' and e.follow_up then update public.emails set status = 'paused', failure = null where id = e.id;
  elsif p_action = 'pause' and e.status = 'scheduled' then update public.emails set status = 'approved', send_at = null where id = e.id;
  elsif p_action = 'resume' and e.status = 'paused' then
    if not public.email_sending_ready() then raise exception 'EMAIL_NOT_CONNECTED'; end if;
    update public.emails set status = case when e.follow_up then 'approved' when started_at is null then 'scheduled' else 'sending' end, failure = null where id = e.id;
  elsif p_action = 'cancel' and e.follow_up and e.status in ('approved','paused') then
    update public.email_messages set status = 'skipped', error = 'cancelled' where email_id = e.id and status = 'queued' and not is_test;
    update public.emails set status = 'cancelled', finished_at = now() where id = e.id;
  elsif p_action = 'cancel' and not e.follow_up and e.status in ('scheduled','sending','paused') then perform app.finish_email(e.id, 'cancelled', null);
  -- Once someone has had it, it stays: the unsubscribe link in their inbox has to keep working.
  elsif p_action = 'delete' and e.started_at is null and e.status in ('draft','in_review','changes_requested','approved','cancelled') and not exists (select 1 from public.email_messages where email_id = e.id and not is_test) then
    perform app.withdraw_email_approval(e.id); delete from public.emails where id = e.id;
  else raise exception 'EMAIL_CLOSED'; end if;
  perform app.audit(e.tenant_id, 'email.' || p_action, 'email', e.id::text, jsonb_build_object('name', e.name));
end $$;

/* Queues one follow-up email to one lead. It only ever goes to someone who agreed, and never twice. */
create function app.email_lead(l public.leads, p_email uuid, p_run uuid, n int, p_automation text, p_dry boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e public.emails; v_to text := lower(trim(l.email)); v_contact public.email_contacts; r jsonb;
begin
  select * into e from public.emails where id = p_email and tenant_id = l.tenant_id and follow_up for share;
  if not found then raise exception 'EMAIL_STEP_GONE'; end if;
  if e.brand_id <> l.brand_id then return '{"result":"skip","why":"other_brand"}'; end if;
  if not app.feature_access(l.tenant_id, 'module.email') then raise exception 'FEATURE_LOCKED:module.email'; end if;
  if e.status <> 'approved' then raise exception 'EMAIL_STEP_NOT_READY'; end if;
  if v_to !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$' then return '{"result":"skip","why":"no_email"}'; end if;
  if l.consent <> 'granted' then return '{"result":"skip","why":"no_consent"}'; end if;
  select * into v_contact from public.email_contacts where tenant_id = l.tenant_id and brand_id = l.brand_id and email = v_to;
  if v_contact.status <> 'subscribed' or exists (select 1 from public.email_blocks where tenant_id = l.tenant_id and brand_id = l.brand_id and email = v_to) then return '{"result":"skip","why":"asked_to_stop"}'; end if;
  if exists (select 1 from public.email_messages where email_id = e.id and recipient = v_to and not is_test) then return '{"result":"skip","why":"had_it"}'; end if;
  if p_dry then return '{"result":"ok"}'; end if;
  r := public.reserve_usage(l.tenant_id, 'email_sends', 1, 'email-step:' || p_run || ':' || n, 691200);
  if not (r ->> 'ok')::boolean then raise exception '%', case when r ->> 'reason' = 'limit_reached' then 'LIMIT_REACHED:email_sends' else 'FEATURE_LOCKED:email_sends' end; end if;
  if v_contact.id is null then
    insert into public.email_contacts (tenant_id, brand_id, email, name, consent_source, consent_note, consent_at) values (l.tenant_id, l.brand_id, v_to, l.name, 'lead', 'Agreed to be contacted, as recorded on the lead', coalesce(l.consent_at, l.created_at)) returning * into v_contact;
  end if;
  insert into public.email_messages (tenant_id, email_id, contact_id, recipient, name, reservation_id) values (l.tenant_id, e.id, v_contact.id, v_to, l.name, (r ->> 'reservation_id')::uuid);
  perform app.log_lead(l, 'note', 'Follow-up email: ' || e.name, jsonb_build_object('automation', p_automation));
  return '{"result":"ok"}';
end $$;

-- ---------------------------------------------------------------- other systems
create function app.open_webhook(p_tenant uuid, p_webhook uuid) returns public.webhooks language plpgsql security definer set search_path = '' as $$
declare h public.webhooks; v_tenant uuid := p_tenant;
begin
  if p_webhook is not null then
    select * into h from public.webhooks where id = p_webhook for update;
    if not found or not app.is_member(h.tenant_id) or p_tenant is not null and p_tenant <> h.tenant_id then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; v_tenant := h.tenant_id;
  end if;
  -- It can carry any lead's details out, so it takes the right to do that, for every brand.
  perform app.require_automation(v_tenant, null); perform app.require_brand(v_tenant, 'leads.export', null);
  return h;
end $$;
create function public.save_webhook(p_tenant uuid, p_webhook uuid, p_name text, p_url text) returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.webhooks := app.open_webhook(p_tenant, p_webhook); v_name text := trim(coalesce(p_name, '')); v_url text := trim(coalesce(p_url, '')); v uuid;
begin
  if length(v_name) not between 1 and 80 or length(v_url) > 500 or v_url !~ '^https://[^\s<>"@]{3,}$' then raise exception 'INVALID_WEBHOOK'; end if;
  if h.id is null then
    if (select count(*) from public.webhooks where tenant_id = p_tenant) >= 10 then raise exception 'TOO_MANY_WEBHOOKS'; end if;
    insert into public.webhooks (tenant_id, name, url, created_by) values (p_tenant, v_name, v_url, auth.uid()) returning id into v;
  else update public.webhooks set name = v_name, url = v_url where id = h.id returning id into v; end if;
  perform app.audit(coalesce(h.tenant_id, p_tenant), 'webhook.saved', 'webhook', v::text, jsonb_build_object('name', v_name, 'host', substring(v_url from '^https://([^/?#]+)')));
  return v;
end $$;
create function public.delete_webhook(p_webhook uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.webhooks := app.open_webhook(null, p_webhook);
begin
  if h.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from public.automations a join public.automation_versions v on v.id = a.live_version_id where a.tenant_id = h.tenant_id and a.is_on and v.steps @> jsonb_build_array(jsonb_build_object('type', 'webhook', 'webhook', h.id))) then raise exception 'WEBHOOK_IN_USE'; end if;
  delete from public.webhooks where id = h.id; perform app.audit(h.tenant_id, 'webhook.deleted', 'webhook', h.id::text, jsonb_build_object('name', h.name));
end $$;
create function public.webhook_secret(p_webhook uuid) returns text language plpgsql security definer set search_path = '' as $$
declare h public.webhooks := app.open_webhook(null, p_webhook);
begin
  if h.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; perform app.audit(h.tenant_id, 'webhook.key_shown', 'webhook', h.id::text, '{}'); return h.secret;
end $$;
create function public.test_webhook(p_webhook uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.webhooks := app.open_webhook(null, p_webhook);
begin
  if h.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if (select count(*) from public.webhook_deliveries where tenant_id = h.tenant_id and lead_id is null and created_at > now() - interval '1 day') >= 50 then raise exception 'TOO_MANY_TESTS_WEBHOOK'; end if;
  insert into public.webhook_deliveries (tenant_id, webhook_id) values (h.tenant_id, h.id);
end $$;
create function public.claim_webhook() returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.webhook_deliveries; h public.webhooks; l public.leads;
begin
  -- Unlike mail, the receiver can spot a repeat by its id, so one that was cut off is sent again.
  update public.webhook_deliveries set status = 'queued' where status = 'sending' and send_after < now() - interval '5 minutes';
  loop
    select * into d from public.webhook_deliveries where status = 'queued' and send_after <= now() order by send_after for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(d.tenant_id, 'module.automation');
    update public.webhook_deliveries set status = 'failed', error = 'subscription_inactive' where id = d.id;
  end loop;
  select * into h from public.webhooks where id = d.webhook_id; select * into l from public.leads where id = d.lead_id;
  update public.webhook_deliveries set status = 'sending', attempts = attempts + 1, send_after = now() where id = d.id;
  return jsonb_build_object('id', d.id, 'url', h.url, 'secret', h.secret, 'body', jsonb_build_object('id', d.id, 'event', case when d.lead_id is null then 'test' else 'lead' end, 'created_at', d.created_at)
    || case when d.lead_id is null then '{}'::jsonb else jsonb_build_object('automation', (select name from public.automations where id = d.automation_id), 'brand', (select name from public.brands where id = l.brand_id),
      'lead', jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'email', l.email, 'city', l.city, 'interest', l.interest, 'value', l.value_minor / 100.0, 'source', l.source, 'campaign', l.campaign, 'consent', l.consent,
        'stage', (select name from public.lead_stages where id = l.stage_id), 'owner', (select full_name from public.profiles where id = l.assigned_to), 'created_at', l.created_at)) end);
end $$;
create function public.finish_webhook(p_delivery uuid, p_code int, p_error text, p_retry boolean) returns void language plpgsql security definer set search_path = '' as $$
declare d public.webhook_deliveries; a public.automations;
begin
  select * into d from public.webhook_deliveries where id = p_delivery and status = 'sending' for update; if not found then return; end if;
  if p_error is null then update public.webhook_deliveries set status = 'sent', code = p_code, error = null, sent_at = now() where id = d.id; return; end if;
  if p_retry and d.lead_id is not null and d.attempts < 6 then update public.webhook_deliveries set status = 'queued', code = p_code, error = left(p_error, 100), send_after = now() + (array['1 minute','5 minutes','30 minutes','2 hours','6 hours']::interval[])[d.attempts] where id = d.id; return; end if;
  update public.webhook_deliveries set status = 'failed', code = p_code, error = left(p_error, 100) where id = d.id;
  select * into a from public.automations where id = d.automation_id; if not found then return; end if;
  perform app.notify(a.tenant_id, coalesce(a.turned_on_by, a.created_by), 'automation', 'automation_failed', 'automation-failed:' || a.id || ':' || current_date, jsonb_build_object('automation', a.name, 'id', a.id), 'automation_failed', null);
end $$;

-- ---------------------------------------------------------------- the two steps
create or replace function app.step_permission(p_type text) returns text language sql immutable set search_path = '' as $$
  select case p_type when 'assign' then 'leads.manage' when 'stage' then 'leads.edit' when 'follow_up' then 'leads.edit' when 'note' then 'leads.edit' when 'only_if' then 'leads.view_all' when 'task' then 'tasks.edit' when 'email' then 'email.manage' when 'webhook' then 'leads.export' else 'automations.manage' end
$$;
/* Asked when an automation is turned on, while someone is there to put it right. */
create function app.check_email_steps(a public.automations) returns void language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; n int := 0; e public.emails;
begin
  for s in select value from jsonb_array_elements(a.steps) loop
    n := n + 1; continue when s ->> 'type' <> 'email';
    select * into e from public.emails where tenant_id = a.tenant_id and id::text = s ->> 'email';
    if e.brand_id is distinct from coalesce(a.brand_id, e.brand_id) then raise exception 'AUTOMATION_STEP:%:email_brand', n; end if;
    if e.status is distinct from 'approved' then raise exception 'AUTOMATION_STEP:%:email_ready', n; end if;
    if not public.email_sending_ready() then raise exception 'EMAIL_NOT_CONNECTED'; end if;
  end loop;
end $$;

do $do$ declare e record; d text; begin
  for e in select * from (values
    (1, 'app.clean_steps(uuid,text,jsonb)', $a$      else raise exception 'AUTOMATION_STEP:%:type', n;$a$, $b$      when 'email' then
        if not exists (select 1 from public.emails where tenant_id = p_tenant and follow_up and id::text = s ->> 'email') then raise exception 'AUTOMATION_STEP:%:email', n; end if;
        o := jsonb_build_object('email', s ->> 'email');
      when 'webhook' then
        if not exists (select 1 from public.webhooks where tenant_id = p_tenant and id::text = s ->> 'webhook') then raise exception 'AUTOMATION_STEP:%:webhook', n; end if;
        o := jsonb_build_object('webhook', s ->> 'webhook');
      else raise exception 'AUTOMATION_STEP:%:type', n;$b$),
    (2, 'app.do_step(public.automations,public.automation_versions,uuid,jsonb,uuid,integer,boolean)', $a$    when 'note' then if not p_dry$a$, $b$    when 'email' then return app.email_lead(l, (s ->> 'email')::uuid, p_run, n, a.name, p_dry);
    when 'webhook' then
      if not exists (select 1 from public.webhooks where tenant_id = a.tenant_id and id::text = s ->> 'webhook') then raise exception 'WEBHOOK_GONE'; end if;
      if not p_dry then insert into public.webhook_deliveries (tenant_id, webhook_id, automation_id, lead_id) values (a.tenant_id, (s ->> 'webhook')::uuid, a.id, l.id); end if;
      return '{"result":"ok"}';
    when 'note' then if not p_dry$b$),
    (3, 'public.turn_on_automation(uuid,integer)', $a$  if a.trigger <> 'schedule' then perform$a$, $b$  perform app.check_email_steps(a);
  if a.trigger <> 'schedule' then perform$b$),
    (4, 'public.run_automations()', $a$  for r in select id from public.automation_runs where status = 'waiting'$a$, $b$  delete from public.webhook_deliveries where id in (select id from public.webhook_deliveries where created_at < now() - interval '90 days' limit 5000);
  for r in select id from public.automation_runs where status = 'waiting'$b$),
    (5, 'public.schedule_email(uuid,uuid,timestamp with time zone)', $a$  if e.status <> 'approved' then$a$, $b$  if e.follow_up then raise exception 'EMAIL_CLOSED'; end if;
  if e.status <> 'approved' then$b$),
    (6, 'public.claim_email_message()', $a$and (x.is_test or y.status = 'sending') order by$a$, $b$and (x.is_test or y.status = 'sending' or y.follow_up and y.status = 'approved') order by$b$),
    (7, 'public.claim_email_message()', $a$      if m.is_test then update$a$, $b$      if m.is_test or e.follow_up then update$b$),
    (8, 'public.claim_email_message()', $a$  for r in select id from public.emails where status in ('sending','paused')$a$, $b$  -- A follow-up that was held back for days no longer fits the moment it was written for.
  update public.email_messages m2 set status = 'skipped', error = 'too_old' from public.emails y where y.id = m2.email_id and y.follow_up and m2.status = 'queued' and m2.created_at < now() - interval '2 days';
  for r in select id from public.emails where status in ('sending','paused')$b$),
    (9, 'public.finish_email_message(uuid,text,text)', $a$  if e.status = 'sending' and v_bad$a$, $b$  if (e.status = 'sending' or e.follow_up and e.status = 'approved') and v_bad$b$)
  ) v(n, f, was, now_is) order by n loop
    d := replace(pg_get_functiondef(e.f::regprocedure), chr(13), '');
    if (length(d) - length(replace(d, e.was, ''))) / length(e.was) <> 1 then raise exception 'edit % does not fit', e.n; end if;
    execute replace(d, e.was, e.now_is);
  end loop;
end $do$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['webhooks','webhook_deliveries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('email_in_use','settle_email_message','email_lead','open_webhook','check_email_steps'))
       or (n.nspname = 'public' and p.proname in ('set_email_use','save_webhook','delete_webhook','webhook_secret','test_webhook','claim_webhook','finish_webhook')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname not in ('claim_webhook','finish_webhook') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant select (id, tenant_id, name, url, created_by, created_at) on public.webhooks to authenticated;
grant select on public.webhook_deliveries to authenticated;
create policy webhooks_read on public.webhooks for select to authenticated using (app.can(tenant_id, 'automations.manage', null) or app.has_support_access(tenant_id));
create policy webhook_deliveries_read on public.webhook_deliveries for select to authenticated using (app.can(tenant_id, 'automations.manage', null) and app.can(tenant_id, 'leads.export', null) or app.has_support_access(tenant_id));

insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values
('send-follow-up-emails', 'guides', 'Send follow-up emails by themselves', 'Write the emails once, then let an automation send them to each new lead, days apart.', $a$Follow-up emails go to one lead at a time, when an automation reaches them.

## Write the emails

1. Open Email Marketing and choose New email.
2. On the email’s page, under How it’s sent, choose Sent by an automation.
3. Get it approved. Do the same for each email in the series.

## Build the series

1. Open Marketing Automation and choose Follow up by email.
2. Choose the first email, how long to wait, and the next email.
3. Add Only carry on if between them, so people you’ve already spoken to don’t get the next one.
4. Choose Save and turn on.

## Who gets them

Only leads with an email address who agreed to be contacted. Nobody gets the same email twice, and anyone who unsubscribes gets no more. If you change an email, it needs approval again, and nothing is sent until then.

Sending works only after our team has connected an email service.$a$, true, 61),
('send-leads-to-another-system', 'guides', 'Send leads to another system', 'Pass each lead to your own software, or to a service such as Zapier or Make.', $a$An automation can pass a lead’s details to any system that accepts webhooks. Ask whoever looks after that system for its webhook address.

## Connect it

1. Open Marketing Automation and choose Other systems.
2. Give it a name and paste the address. It has to start with https://.
3. Choose Send a test and check that it arrived.

## Use it

Add the step Send the lead to another system to an automation. If the other system doesn’t answer, we try five more times over about nine hours. Then we tell the person who turned the automation on.

## For your developer

Each message is JSON sent by POST. The X-Vorynto-Signature header holds a timestamp and an HMAC-SHA256 of the timestamp, a full stop and the body, made with the signing key on that page. Messages can arrive twice, so ignore an id you’ve already seen.$a$, true, 62) on conflict (slug) do nothing;
