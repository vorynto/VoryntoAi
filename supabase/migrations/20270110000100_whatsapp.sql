-- WhatsApp: a shared inbox, an assistant that answers from saved facts, and practice chats that need no WhatsApp account.

-- ---------------------------------------------------------------- tables
create table public.whatsapp_numbers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  kind text not null check (kind in ('practice','cloud')), -- practice: nothing ever leaves our database
  name text not null check (length(name) between 1 and 80),
  phone text not null default '' check (length(phone) <= 30),
  phone_number_id text unique check (phone_number_id ~ '^\d{5,30}$'), -- Meta's id for the number
  waba_id text check (waba_id ~ '^\d{5,30}$'),
  status text not null default 'on' check (status in ('on','off')),
  -- ai: the assistant answers. assist: it drafts and a person sends. human: people only.
  mode text not null default 'assist' check (mode in ('ai','assist','human')),
  intro text not null default 'You’re talking to our automated assistant. Reply PERSON to reach someone.' check (length(intro) <= 300),
  handover text not null default 'Thank you. Someone from our team will reply to you here.' check (length(handover) <= 500),
  make_leads boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check ((kind = 'cloud') = (phone_number_id is not null)),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create unique index whatsapp_numbers_practice_idx on public.whatsapp_numbers (tenant_id, brand_id) where kind = 'practice';
create table public.whatsapp_chats (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  number_id uuid not null,
  -- WhatsApp lets people hide their number, so a customer is known by Meta's id, by phone number, or by both.
  contact_id text check (length(contact_id) between 1 and 200),
  phone text check (phone ~ '^\d{7,15}$'),
  name text not null default '' check (length(name) <= 120),
  status text not null default 'open' check (status in ('open','closed')),
  mode text check (mode in ('ai','assist','human')), -- null: the number's own setting
  needs_person boolean not null default false,
  reason text not null default '',
  assigned_to uuid references public.profiles (id) on delete set null,
  lead_id uuid,
  tags text[] not null default '{}',
  opted_out_at timestamptz,
  window_start timestamptz,
  introduced_at timestamptz,
  last_in_id bigint,
  last_in_at timestamptz,
  last_out_at timestamptz,
  last_at timestamptz not null default now(),
  last_text text not null default '',
  draft text not null default '' check (length(draft) <= 4000),
  draft_facts uuid[] not null default '{}',
  waiting boolean not null default false, -- the customer wrote last
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (number_id, contact_id),
  unique (number_id, phone),
  check (contact_id is not null or phone is not null),
  foreign key (tenant_id, number_id) references public.whatsapp_numbers (tenant_id, id) on delete cascade,
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete set null (lead_id)
);
create index whatsapp_chats_inbox_idx on public.whatsapp_chats (tenant_id, status, last_at desc);
create index whatsapp_chats_lead_idx on public.whatsapp_chats (tenant_id, lead_id) where lead_id is not null;
create table public.whatsapp_messages (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  chat_id uuid not null,
  author text not null check (author in ('customer','person','ai','system','note')), -- system: a fixed text the company wrote
  user_id uuid references public.profiles (id) on delete set null,
  with_ai boolean not null default false, -- a person sent it, starting from the assistant's draft
  kind text not null default 'text' check (length(kind) between 1 and 40),
  body text not null default '' check (length(body) <= 5000),
  fact_ids uuid[] not null default '{}',
  status text not null check (status in ('received','queued','sending','sent','delivered','read','failed')),
  error text,
  provider_id text unique,
  client_key text,
  attempts int not null default 0,
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (chat_id, client_key),
  foreign key (tenant_id, chat_id) references public.whatsapp_chats (tenant_id, id) on delete cascade
);
create index whatsapp_messages_chat_idx on public.whatsapp_messages (chat_id, id desc);
create index whatsapp_messages_out_idx on public.whatsapp_messages (id) where status in ('queued','sending');
create table public.whatsapp_quick_replies (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index whatsapp_quick_replies_idx on public.whatsapp_quick_replies (tenant_id, title);
do $$ declare t text; begin
  foreach t in array array['whatsapp_numbers','whatsapp_chats','whatsapp_quick_replies'] loop
    execute format('create trigger %1$s_touch before update on public.%1$s for each row execute function app.touch_updated_at()', t);
    execute format('create trigger %1$s_lock_tenant before update on public.%1$s for each row execute function app.lock_tenant_id()', t);
  end loop;
end $$;
create trigger whatsapp_messages_lock_tenant before update on public.whatsapp_messages for each row execute function app.lock_tenant_id();

-- Real numbers count towards the plan. Practice ones don't.
create or replace function app.resource_count(p_tenant uuid, p_feature text) returns bigint language sql stable security definer set search_path = '' as $$
  select case p_feature
    when 'users' then (select count(*) from public.tenant_memberships where tenant_id = p_tenant and status = 'active')
                    + (select count(*) from public.invitations where tenant_id = p_tenant and status = 'pending' and expires_at > now())
    when 'brands' then (select count(*) from public.brands where tenant_id = p_tenant and status = 'active')
    when 'projects' then (select count(*) from public.projects where tenant_id = p_tenant and status = 'active')
    when 'landing_pages' then (select count(*) from public.landing_pages where tenant_id = p_tenant and published_version_id is not null)
    when 'whatsapp_numbers' then (select count(*) from public.whatsapp_numbers where tenant_id = p_tenant and kind = 'cloud' and status = 'on')
    else 0 end
$$;
create trigger whatsapp_numbers_limit_new after insert on public.whatsapp_numbers for each row when (new.kind = 'cloud' and new.status = 'on') execute function app.enforce_resource_limit('whatsapp_numbers');
create trigger whatsapp_numbers_limit_on after update of status on public.whatsapp_numbers for each row when (new.kind = 'cloud' and new.status = 'on' and old.status = 'off') execute function app.enforce_resource_limit('whatsapp_numbers');

alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check check (kind in ('lead','task','approval','post','billing','automation','support','chat'));
alter table public.notification_settings drop constraint notification_settings_kind_check, add constraint notification_settings_kind_check check (kind in ('lead','task','approval','post','automation','support','chat'));
alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply'));

-- ---------------------------------------------------------------- who may do what
/* Brands whose chats the caller may read. Evaluated once per query. */
create function app.chat_brands() returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.id), '{}') from public.brands b where
    exists (select 1 from public.tenant_memberships m where m.tenant_id = b.tenant_id and m.user_id = (select auth.uid()) and m.status = 'active'
      and (m.is_owner or (exists (select 1 from public.role_permissions p where p.role_id = m.role_id and p.permission_key = 'whatsapp.view')
        and (m.all_brands or exists (select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = b.id)))))
    or app.has_support_access(b.tenant_id)
$$;
create function app.require_whatsapp_setup(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'integrations.manage', p_brand);
  if not app.feature_access(p_tenant, 'module.whatsapp') then raise exception 'FEATURE_LOCKED:module.whatsapp' using errcode = '42501'; end if;
end $$;
create function app.open_chat(p_chat uuid) returns public.whatsapp_chats language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats;
begin
  select * into c from public.whatsapp_chats where id = p_chat for update;
  if not found or not app.is_member(c.tenant_id) or not app.can_access_brand(c.tenant_id, c.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(c.tenant_id, 'whatsapp.reply', c.brand_id);
  return c;
end $$;
create function app.chat_mode(c public.whatsapp_chats) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(c.mode, n.mode) from public.whatsapp_numbers n where n.id = c.number_id
$$;
create function app.can_answer(p_tenant uuid, p_user uuid, p_brand uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.user_in_brand(p_tenant, p_user, p_brand) and app.user_has_permission(p_user, p_tenant, 'whatsapp.reply')
$$;
/* Tells the person who has the chat, or everyone who can answer it. Practice never sends email. */
create function app.notify_chat(c public.whatsapp_chats, p_event text, p_dedupe text, p_email boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_practice boolean := (select kind = 'practice' from public.whatsapp_numbers where id = c.number_id);
begin
  perform app.notify(c.tenant_id, m.user_id, 'chat', p_event, p_dedupe, jsonb_build_object('chat', c.id, 'customer', coalesce(nullif(c.name, ''), 'a customer'), 'practice', v_practice), case when p_email and not v_practice then p_event end, null)
    from public.tenant_memberships m where m.tenant_id = c.tenant_id and m.status = 'active' and m.user_id is distinct from auth.uid() and app.can_answer(c.tenant_id, m.user_id, c.brand_id)
      and (c.assigned_to is null or m.user_id = c.assigned_to or not app.can_answer(c.tenant_id, c.assigned_to, c.brand_id));
end $$;

-- ---------------------------------------------------------------- sending
/* The one way out. It keeps WhatsApp's rules: only within 24 hours of the customer's last message, and nothing after STOP unless they write again. */
create function app.add_reply(p_chat uuid, p_author text, p_body text, p_facts uuid[], p_with_ai boolean, p_key text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats; n public.whatsapp_numbers; r jsonb; v bigint; v_body text := trim(coalesce(p_body, ''));
begin
  select * into c from public.whatsapp_chats where id = p_chat for update;
  select * into n from public.whatsapp_numbers where id = c.number_id;
  if length(v_body) not between 1 and 4000 then raise exception 'INVALID_CHAT_MESSAGE'; end if;
  if n.status = 'off' then raise exception 'NUMBER_OFF'; end if;
  if c.opted_out_at is not null and (p_author <> 'person' or c.last_in_at <= c.opted_out_at) then raise exception 'OPTED_OUT'; end if;
  if c.last_in_at is null or c.last_in_at < now() - interval '24 hours' then raise exception 'WINDOW_CLOSED'; end if;
  if n.kind = 'cloud' then
    -- One conversation is counted for each 24-hour window in which we answered.
    r := public.reserve_usage(c.tenant_id, 'whatsapp_conversations', 1, 'chat:' || c.id || ':' || extract(epoch from c.window_start)::bigint, 3600);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:whatsapp_conversations'; end if;
      raise exception 'FEATURE_LOCKED:whatsapp_conversations:%', r ->> 'reason' using errcode = '42501';
    end if;
    if r ->> 'status' = 'reserved' then perform public.consume_usage((r ->> 'reservation_id')::uuid, null); end if;
  end if;
  insert into public.whatsapp_messages (tenant_id, chat_id, author, user_id, with_ai, body, fact_ids, status, client_key, sent_at)
    values (c.tenant_id, c.id, p_author, case when p_author = 'person' then auth.uid() end, p_with_ai, v_body, coalesce(p_facts, '{}'), case when n.kind = 'practice' then 'delivered' else 'queued' end, p_key, case when n.kind = 'practice' then now() end) returning id into v;
  update public.whatsapp_chats set last_out_at = now(), last_at = now(), last_text = case when p_author = 'system' then last_text else left(v_body, 160) end, draft = '', waiting = case when p_author = 'system' then waiting else false end where id = c.id;
  return v;
end $$;
/* Passes a chat to people. The customer hears about it once, and only where the assistant was answering. */
create function app.hand_over(p_chat uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats; n public.whatsapp_numbers; v_first boolean;
begin
  select * into c from public.whatsapp_chats where id = p_chat for update;
  select * into n from public.whatsapp_numbers where id = c.number_id;
  v_first := not c.needs_person;
  update public.whatsapp_chats set needs_person = true, reason = p_reason where id = c.id returning * into c;
  if v_first and app.chat_mode(c) = 'ai' and n.handover <> '' and p_reason not in ('opted_out','limit','not_sent') and app.feature_access(c.tenant_id, 'module.whatsapp') then
    begin perform app.add_reply(c.id, 'system', n.handover, null, false, null);
    exception when raise_exception or insufficient_privilege then null; end; -- a closed window or used-up plan must not lose the hand-over itself
  end if;
  perform app.notify_chat(c, 'chat_needs_person', 'chat-person:' || c.id || ':' || coalesce(c.last_in_id, 0), true);
end $$;
/* Queues one reply for whatever the customer has written so far. Several quick messages share it. */
create function app.queue_chat_reply(c public.whatsapp_chats) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid; v_job uuid := gen_random_uuid(); r jsonb;
begin
  -- skip locked: a worker that is just taking the job will answer the older messages, and its answer is then dropped for a newer one.
  select id into v from public.ai_jobs where entity_id = c.id and kind = 'whatsapp.reply' and status = 'queued' for update skip locked limit 1;
  if v is not null then update public.ai_jobs set run_after = least(now() + interval '3 seconds', created_at + interval '15 seconds') where id = v; return; end if;
  if exists (select 1 from app.usable_providers(c.tenant_id)) then r := public.reserve_usage(c.tenant_id, 'ai_credits', 1, 'job:' || v_job, 86400); end if;
  if not coalesce((r ->> 'ok')::boolean, false) then
    if app.chat_mode(c) = 'ai' then perform app.hand_over(c.id, 'no_ai'); end if;
    return;
  end if;
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, reservation_id, idempotency_key, run_after) values (v_job, c.tenant_id, c.brand_id, 'whatsapp.reply', c.id, (r ->> 'reservation_id')::uuid, 'chat:' || v_job, now() + interval '3 seconds');
end $$;

-- ---------------------------------------------------------------- leads
create function app.chat_lead(p_chat uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats; l public.leads; v jsonb; v_id uuid; v_new boolean; a bigint;
begin
  select * into c from public.whatsapp_chats where id = p_chat for update;
  if (select kind from public.whatsapp_numbers where id = c.number_id) = 'practice' then raise exception 'PRACTICE_CHAT'; end if;
  if c.lead_id is not null then return c.lead_id; end if;
  if c.phone is null then raise exception 'CHAT_PHONE_HIDDEN'; end if;
  v := app.clean_lead(jsonb_build_object('name', coalesce(nullif(trim(c.name), ''), '+' || c.phone), 'phone', '+' || c.phone));
  perform app.lock_leads(c.tenant_id);
  v_id := app.same_lead(c.tenant_id, c.brand_id, v ->> 'phone_key', ''); v_new := v_id is null;
  if v_new then
    l := app.insert_lead(c.tenant_id, c.brand_id, v, 'whatsapp', 'unknown', case when c.assigned_to is not null and app.can_hold_lead(c.tenant_id, c.assigned_to, c.brand_id) then c.assigned_to else app.next_in_rotation(c.tenant_id, c.brand_id) end, null, '{}');
    perform app.count_leads(c.tenant_id, 1, 'lead:' || l.id);
    a := app.log_lead(l, 'created', '', '{"source":"whatsapp"}');
    if l.assigned_to is not null then perform app.notify_lead(l, l.assigned_to, 'lead_new', 'lead-new:' || a); end if;
  else
    select * into l from public.leads where id = v_id; perform app.log_lead(l, 'enquiry', '', '{"source":"whatsapp"}');
  end if;
  update public.whatsapp_chats set lead_id = l.id where id = c.id;
  return l.id;
end $$;

-- ---------------------------------------------------------------- receiving
/* Stores a customer's message and decides what happens next. Returns null for one we already have. */
create function app.receive_message(n public.whatsapp_numbers, p_contact text, p_phone text, p_name text, p_id text, p_kind text, p_body text, p_at timestamptz) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats; v bigint; v_word text; v_mode text; v_new boolean := false; v_at timestamptz := least(coalesce(p_at, now()), now());
  v_body text := left(trim(coalesce(p_body, '')), 4096); v_name text := left(trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), 120);
begin
  perform pg_advisory_xact_lock(hashtextextended(n.id::text || ':chats', 0));
  if exists (select 1 from public.whatsapp_messages where provider_id = p_id) then return null; end if;
  select * into c from public.whatsapp_chats where number_id = n.id and (contact_id = p_contact or phone = p_phone) order by (contact_id is not distinct from p_contact) desc limit 1 for update;
  if not found then
    v_new := true;
    insert into public.whatsapp_chats (tenant_id, brand_id, number_id, contact_id, phone, name) values (n.tenant_id, n.brand_id, n.id, p_contact, p_phone, v_name) returning * into c;
  end if;
  insert into public.whatsapp_messages (tenant_id, chat_id, author, kind, body, status, provider_id, created_at) values (c.tenant_id, c.id, 'customer', p_kind, v_body, 'received', p_id, v_at) returning id into v;
  update public.whatsapp_chats set name = case when v_name <> '' then v_name else name end,
    contact_id = case when contact_id is null and not exists (select 1 from public.whatsapp_chats o where o.number_id = n.id and o.contact_id = p_contact) then p_contact else contact_id end,
    phone = case when phone is null and not exists (select 1 from public.whatsapp_chats o where o.number_id = n.id and o.phone = p_phone) then p_phone else phone end,
    window_start = case when last_in_at is null or v_at > last_in_at + interval '24 hours' then v_at else window_start end,
    last_in_at = greatest(last_in_at, v_at), last_in_id = v, last_at = now(), last_text = left(case when v_body = '' then '[' || p_kind || ']' else v_body end, 160), status = 'open', waiting = true,
    draft = '', draft_facts = app.facts_for(n.tenant_id, n.brand_id, v_body) where id = c.id returning * into c;

  if v_new and n.kind = 'cloud' and n.make_leads and c.phone is not null and app.feature_access(n.tenant_id, 'module.crm') then
    begin perform app.chat_lead(c.id); exception when raise_exception or insufficient_privilege then null; end; -- a full lead allowance must not lose the message
    select * into c from public.whatsapp_chats where id = c.id;
  end if;
  v_word := trim(both ' .!?"''' from lower(regexp_replace(v_body, '\s+', ' ', 'g')));
  if v_word in ('stop','stop all','unsubscribe','opt out','stop messages','நிறுத்து','நிறுத்தவும்','बंद करो','बंद करें','रोकें') then
    update public.whatsapp_chats set opted_out_at = v_at, waiting = false, needs_person = false, reason = '' where id = c.id;
    if c.lead_id is not null then
      update public.leads set consent = 'declined', consent_at = now(), version = version + 1 where id = c.lead_id and consent <> 'declined';
      if found then perform app.log_lead(l, 'consent', '', '{"to":"declined"}') from public.leads l where l.id = c.lead_id; end if;
    end if;
    return c.id;
  end if;
  if c.opted_out_at is not null and v_word in ('start','unstop') then update public.whatsapp_chats set opted_out_at = null, waiting = false where id = c.id; return c.id; end if;
  if n.status = 'off' or not app.feature_access(n.tenant_id, 'module.whatsapp') then return c.id; end if;
  v_mode := app.chat_mode(c);
  if c.opted_out_at is not null then perform app.hand_over(c.id, 'opted_out');
  elsif v_word in ('person','human','agent','talk to a person','speak to a person','talk to someone','call me','நபர்','व्यक्ति') then perform app.hand_over(c.id, 'asked');
  elsif p_kind <> 'text' then perform app.hand_over(c.id, 'media');
  elsif v_mode = 'ai' and not c.needs_person then
    if v_at < now() - interval '15 minutes' then perform app.hand_over(c.id, 'late'); else perform app.queue_chat_reply(c); end if;
  else
    if v_mode = 'assist' and v_at > now() - interval '15 minutes' then perform app.queue_chat_reply(c); end if;
    perform app.notify_chat(c, 'chat_new', 'chat-new:' || c.id || ':' || coalesce(extract(epoch from c.last_out_at)::bigint, 0), false);
  end if;
  return c.id;
end $$;
/* From Meta. Unknown numbers are ignored, and answered with false. */
create function public.receive_whatsapp(p_phone_number_id text, p_contact text, p_phone text, p_name text, p_id text, p_kind text, p_body text, p_at timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
declare n public.whatsapp_numbers;
begin
  select * into n from public.whatsapp_numbers where phone_number_id = p_phone_number_id and kind = 'cloud';
  if not found then return false; end if;
  perform app.receive_message(n, nullif(p_contact, ''), nullif(p_phone, ''), p_name, p_id, p_kind, p_body, p_at);
  return true;
end $$;
/* Delivery news can arrive late or out of order, so a message only moves forward. */
create function public.whatsapp_delivery(p_id text, p_status text, p_error text) returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.whatsapp_messages; v_order text[] := array['queued','sending','sent','delivered','read'];
begin
  select * into m from public.whatsapp_messages where provider_id = p_id and author <> 'customer' for update;
  if not found then return false; end if;
  if p_status = 'failed' then
    if m.status in ('delivered','read','failed') then return true; end if;
    update public.whatsapp_messages set status = 'failed', error = left(p_error, 200) where id = m.id;
    perform app.hand_over(m.chat_id, 'not_sent');
  elsif p_status in ('sent','delivered','read') and m.status <> 'failed' and array_position(v_order, p_status) > array_position(v_order, m.status) then
    update public.whatsapp_messages set status = p_status where id = m.id;
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------- worker: sending
create function public.claim_whatsapp_message() returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.whatsapp_messages; c public.whatsapp_chats; r record;
begin
  -- WhatsApp has no way to ask "did this one go out?". A message whose worker died is marked, never sent twice.
  for r in select * from public.whatsapp_messages where status = 'sending' and send_after < now() - interval '2 minutes' for update skip locked loop
    update public.whatsapp_messages set status = 'failed', error = 'unsure' where id = r.id; perform app.hand_over(r.chat_id, 'not_sent');
  end loop;
  loop
    select * into m from public.whatsapp_messages x where status = 'queued' and send_after <= now()
      and not exists (select 1 from public.whatsapp_messages e where e.chat_id = x.chat_id and e.id < x.id and e.status in ('queued','sending')) order by id for update skip locked limit 1;
    if not found then return null; end if;
    select * into c from public.whatsapp_chats where id = m.chat_id;
    exit when c.last_in_at > now() - interval '24 hours' and (c.opted_out_at is null or (m.author = 'person' and c.last_in_at > c.opted_out_at)) and m.created_at > now() - interval '1 hour'
      and (select status from public.whatsapp_numbers where id = c.number_id) = 'on';
    update public.whatsapp_messages set status = 'failed', error = 'too_late' where id = m.id; perform app.hand_over(c.id, 'not_sent');
  end loop;
  update public.whatsapp_messages set status = 'sending', attempts = attempts + 1, send_after = now() where id = m.id;
  return jsonb_build_object('id', m.id, 'body', m.body, 'phone', c.phone, 'contact', c.contact_id, 'from', (select phone_number_id from public.whatsapp_numbers where id = c.number_id));
end $$;
create function public.finish_whatsapp_message(p_message bigint, p_provider_id text, p_error text, p_retry boolean) returns void language plpgsql security definer set search_path = '' as $$
declare m public.whatsapp_messages;
begin
  select * into m from public.whatsapp_messages where id = p_message and status = 'sending' for update;
  if not found then return; end if;
  if p_provider_id is not null then update public.whatsapp_messages set status = 'sent', provider_id = p_provider_id, sent_at = now(), error = null where id = m.id; return; end if;
  if p_retry and m.attempts < 5 then update public.whatsapp_messages set status = 'queued', error = left(p_error, 200), send_after = now() + make_interval(secs => 5 * (3 ^ m.attempts)::int) where id = m.id; return; end if;
  update public.whatsapp_messages set status = 'failed', error = left(coalesce(p_error, 'unknown'), 200) where id = m.id;
  perform app.hand_over(m.chat_id, 'not_sent');
end $$;

-- ---------------------------------------------------------------- worker: writing
/* Facts for a reply: the ones that share words with the last questions. A question in another language shares none, so then the 15 newest are offered instead. */
create function app.chat_facts(p_chat uuid) returns uuid[] language sql stable security definer set search_path = '' as $$
  with c as (select * from public.whatsapp_chats where id = p_chat),
    q as (select app.facts_for(c.tenant_id, c.brand_id, (select string_agg(body, ' ') from (select body from public.whatsapp_messages where chat_id = c.id and author = 'customer' order by id desc limit 3) x)) ids from c)
  select case when q.ids <> '{}' then q.ids else array(select f.id from public.knowledge_facts f, c where f.tenant_id = c.tenant_id and (f.brand_id is null or f.brand_id = c.brand_id) order by f.updated_at desc limit 15) end from q
$$;
create function public.complete_chat_job(p_job uuid, p_token uuid, p_action text, p_text text, p_facts uuid[], p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; c public.whatsapp_chats; n public.whatsapp_numbers; v_mode text; v_facts uuid[]; v_intro boolean;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'whatsapp.reply' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  perform public.consume_usage(j.reservation_id, case when p_made_with = 'none' then 0 end);
  perform app.finish_job(j.id, 'succeeded', null);
  select * into c from public.whatsapp_chats where id = j.entity_id for update;
  if not found then return true; end if;
  select * into n from public.whatsapp_numbers where id = c.number_id; v_mode := app.chat_mode(c);
  -- The customer wrote again, or a person already answered: this reply is out of date.
  if c.last_in_id is distinct from (j.input ->> 'upto')::bigint or not c.waiting or v_mode = 'human' or c.opted_out_at is not null then return true; end if;
  v_facts := array(select id from public.knowledge_facts where id = any (coalesce(p_facts, '{}')) and tenant_id = c.tenant_id and (brand_id is null or brand_id = c.brand_id));
  if v_mode = 'assist' or c.needs_person then
    if p_action in ('answer','greet') then update public.whatsapp_chats set draft = left(p_text, 4000), draft_facts = case when v_facts <> '{}' then v_facts else draft_facts end where id = c.id; end if;
    return true;
  end if;
  -- An answer needs a saved fact behind it. Anything else goes to a person.
  if p_action = 'greet' or (p_action = 'answer' and v_facts <> '{}') then
    v_intro := n.intro <> '' and (c.introduced_at is null or c.introduced_at < c.window_start);
    begin
      perform app.add_reply(c.id, 'ai', case when v_intro then n.intro || E'\n\n' else '' end || p_text, v_facts, false, null);
      if v_intro then update public.whatsapp_chats set introduced_at = now() where id = c.id; end if;
    exception when raise_exception or insufficient_privilege then perform app.hand_over(c.id, case when sqlerrm like 'LIMIT_REACHED%' then 'limit' else 'failed' end); end;
  else perform app.hand_over(c.id, case when p_made_with = 'none' then 'no_ai' else 'unsure' end); end if;
  return true;
end $$;
-- Changed from the Command Center version: a chat nobody could write for goes to a person.
create or replace function app.finish_job(p_job uuid, p_status text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  update public.ai_jobs set status = p_status, error = p_error, finished_at = now(), lock_token = null, locked_until = null
    where id = p_job and status in ('queued','running') returning * into j;
  if not found then return; end if;
  if p_status <> 'succeeded' then
    if j.reservation_id is not null then perform public.release_usage(j.reservation_id); end if; -- website checks reserve nothing
    if j.kind = 'poster.generate' then
      update public.designs set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    elsif j.kind = 'site.check' then
      update public.site_checks set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error, finished_at = now() where id = j.entity_id and status = 'running';
    elsif j.kind = 'command.plan' then
      update public.commands set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error where id = j.entity_id and status = 'planning';
    elsif j.kind = 'whatsapp.reply' then
      if p_status = 'failed' and exists (select 1 from public.whatsapp_chats c where c.id = j.entity_id and c.waiting and app.chat_mode(c) = 'ai') then perform app.hand_over(j.entity_id, 'failed'); end if;
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $$;
-- Changed from the Command Center version: chats go first, wait at most ten minutes, and bring their last messages.
create or replace function public.claim_ai_job(p_worker text, p_lease_seconds int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; r record; v_busy boolean;
begin
  -- A worker that died holds a lease that runs out. Its job is retried, then given up and refunded.
  for r in select * from public.ai_jobs where status = 'running' and locked_until < now() for update skip locked loop
    if r.attempts >= r.max_attempts then perform app.finish_job(r.id, 'failed', 'worker_lost');
    else update public.ai_jobs set status = 'queued', lock_token = null, locked_until = null where id = r.id; end if;
  end loop;
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - case when kind = 'whatsapp.reply' then interval '10 minutes' else interval '12 hours' end for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- A website check takes minutes. One per worker at a time, so posters and captions never wait behind them.
  v_busy := (select count(*) from public.ai_jobs where kind = 'site.check' and status = 'running') >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'));
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and (kind <> 'site.check' or not v_busy) order by (kind = 'whatsapp.reply') desc, run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' else 'module.poster_design' end);
    perform app.finish_job(j.id, 'failed', 'subscription_inactive');
  end loop;
  update public.ai_jobs set status = 'running', attempts = attempts + 1, locked_by = p_worker, lock_token = gen_random_uuid(),
    input = case when kind = 'whatsapp.reply' then jsonb_build_object('upto', (select last_in_id from public.whatsapp_chats where id = entity_id)) else input end,
    locked_until = now() + make_interval(secs => p_lease_seconds) where id = j.id returning * into j;
  return jsonb_build_object(
    'id', j.id, 'token', j.lock_token, 'kind', j.kind, 'attempt', j.attempts, 'tenant_id', j.tenant_id, 'input', j.input,
    'brand', (select jsonb_build_object('id', b.id, 'name', b.name, 'description', b.description, 'website', b.website, 'tone', b.tone_of_voice,
                'guide', jsonb_build_object('sells', b.sells, 'audience', b.audience, 'strengths', b.strengths, 'words_to_use', b.words_to_use, 'words_to_avoid', b.words_to_avoid, 'rules', b.rules),
                'primary', b.primary_color, 'secondary', b.secondary_color) from public.brands b where b.id = j.brand_id),
    'business', (select jsonb_build_object('category', t.business_category, 'profile', t.business_profile) from public.tenants t where t.id = j.tenant_id),
    'logo', (select jsonb_build_object('id', a.id, 'width', a.width, 'height', a.height, 'path', a.storage_path) from public.brand_assets a
             where a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.kind = 'logo' order by a.created_at desc limit 1),
    'photo', (select jsonb_build_object('id', a.id, 'width', a.width, 'height', a.height, 'path', a.storage_path) from public.brand_assets a
             where a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.kind = 'photo' and a.id::text = j.input -> 'brief' ->> 'photoId'),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'name', c.name, 'max', c.max_length) order by c.sort_order), '[]')
             from public.social_channels c where j.input -> 'channels' ? c.key),
    'facts', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'title', f.title, 'body', f.body)), '[]') from public.commands c join public.knowledge_facts f on f.id = any (c.fact_ids) where j.kind = 'command.plan' and c.id = j.entity_id),
    -- The last messages, without the customer's name or number, and the facts that share words with what they last asked.
    'chat', case when j.kind = 'whatsapp.reply' then jsonb_build_object(
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('from', case author when 'customer' then 'customer' when 'person' then 'team' else 'assistant' end, 'text', left(body, 1000)) order by id), '[]')
        from (select * from public.whatsapp_messages where chat_id = j.entity_id and author <> 'note' and kind = 'text' order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.chat_facts(j.entity_id)))) end,
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'command.plan' or j.reservation_id is not null));
end $$;

-- ---------------------------------------------------------------- people: setting up
create function public.start_whatsapp_practice(p_tenant uuid, p_brand uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.require_whatsapp_setup(p_tenant, p_brand);
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  insert into public.whatsapp_numbers (tenant_id, brand_id, kind, name) values (p_tenant, p_brand, 'practice', 'Practice') on conflict (tenant_id, brand_id) where kind = 'practice' do nothing;
  select id into v from public.whatsapp_numbers where tenant_id = p_tenant and brand_id = p_brand and kind = 'practice';
  return v;
end $$;
create function public.save_whatsapp_number(p_number uuid, p_name text, p_on boolean, p_mode text, p_intro text, p_handover text, p_make_leads boolean) returns void language plpgsql security definer set search_path = '' as $$
declare n public.whatsapp_numbers; v_name text := trim(coalesce(p_name, '')); v_intro text := trim(coalesce(p_intro, '')); v_handover text := trim(coalesce(p_handover, ''));
begin
  select * into n from public.whatsapp_numbers where id = p_number for update;
  if not found or not app.is_member(n.tenant_id) or not app.can_access_brand(n.tenant_id, n.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_whatsapp_setup(n.tenant_id, n.brand_id);
  if length(v_name) not between 1 and 80 or length(v_intro) > 300 or length(v_handover) > 500 or p_mode is null or p_mode not in ('ai','assist','human') then raise exception 'INVALID_NUMBER'; end if;
  if p_mode = 'ai' and v_intro = '' then raise exception 'INTRO_REQUIRED'; end if; -- customers are always told they are talking to a machine
  update public.whatsapp_numbers set name = v_name, status = case when p_on then 'on' else 'off' end, mode = p_mode, intro = v_intro, handover = v_handover, make_leads = coalesce(p_make_leads, false) where id = n.id;
  perform app.audit(n.tenant_id, 'whatsapp.number_changed', 'whatsapp_number', n.id::text, jsonb_build_object('mode', p_mode, 'on', p_on));
end $$;
create function public.save_quick_reply(p_tenant uuid, p_reply uuid, p_title text, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; v_title text := trim(coalesce(p_title, '')); v_body text := trim(coalesce(p_body, ''));
begin
  perform app.require_whatsapp_setup(p_tenant, null);
  if length(v_title) not between 1 and 60 or length(v_body) not between 1 and 1000 then raise exception 'INVALID_QUICK_REPLY'; end if;
  if p_reply is null then
    if (select count(*) from public.whatsapp_quick_replies where tenant_id = p_tenant) >= 50 then raise exception 'INVALID_QUICK_REPLY'; end if;
    insert into public.whatsapp_quick_replies (tenant_id, title, body) values (p_tenant, v_title, v_body) returning id into v;
  else
    update public.whatsapp_quick_replies set title = v_title, body = v_body where id = p_reply and tenant_id = p_tenant returning id into v;
    if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  return v;
end $$;
create function public.delete_quick_reply(p_tenant uuid, p_reply uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_whatsapp_setup(p_tenant, null);
  delete from public.whatsapp_quick_replies where id = p_reply and tenant_id = p_tenant;
end $$;

-- ---------------------------------------------------------------- people: chats
/* Plays the customer. Works only on a practice number, so it can never put words in a real customer's mouth. */
create function public.write_as_customer(p_number uuid, p_chat uuid, p_name text, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n public.whatsapp_numbers; v_contact text;
begin
  select * into n from public.whatsapp_numbers where id = p_number;
  if not found or not app.is_member(n.tenant_id) or not app.can_access_brand(n.tenant_id, n.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(n.tenant_id, 'whatsapp.reply', n.brand_id);
  if n.kind <> 'practice' then raise exception 'NOT_PRACTICE'; end if;
  if n.status = 'off' then raise exception 'NUMBER_OFF'; end if;
  if length(trim(coalesce(p_text, ''))) not between 1 and 4000 then raise exception 'INVALID_CHAT_MESSAGE'; end if;
  if p_chat is null then
    if (select count(*) from public.whatsapp_chats where number_id = n.id) >= 100 then raise exception 'TOO_MANY_PRACTICE_CHATS'; end if;
    v_contact := 'practice-' || gen_random_uuid();
  else select contact_id into v_contact from public.whatsapp_chats where id = p_chat and number_id = n.id; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; end if;
  return app.receive_message(n, v_contact, null, p_name, 'practice-' || gen_random_uuid(), 'text', p_text, now());
end $$;
/* p_seen is the last customer message on the sender's screen. If there is a newer one, they read it first. */
create function public.send_chat_reply(p_chat uuid, p_body text, p_seen bigint, p_with_ai boolean, p_key text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat); v bigint;
begin
  select id into v from public.whatsapp_messages where chat_id = c.id and client_key = p_key;
  if found then return v; end if;
  if c.last_in_id is distinct from p_seen then raise exception 'CHAT_MOVED_ON'; end if;
  v := app.add_reply(c.id, 'person', p_body, case when p_with_ai then c.draft_facts end, coalesce(p_with_ai, false), p_key);
  -- Once a person steps in, the assistant stays out of this chat until someone gives it back.
  update public.whatsapp_chats set needs_person = false, reason = '', status = 'open', mode = case when app.chat_mode(c) = 'ai' then 'human' else mode end, assigned_to = coalesce(assigned_to, auth.uid()) where id = c.id;
  return v;
end $$;
create function public.add_chat_note(p_chat uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat); v_body text := trim(coalesce(p_body, ''));
begin
  if length(v_body) not between 1 and 2000 then raise exception 'NOTE_REQUIRED'; end if;
  insert into public.whatsapp_messages (tenant_id, chat_id, author, user_id, body, status) values (c.tenant_id, c.id, 'note', auth.uid(), v_body, 'received');
end $$;
create function public.set_chat_mode(p_chat uuid, p_mode text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat);
begin
  if p_mode is null or p_mode not in ('ai','assist','human') then raise exception 'INVALID_NUMBER'; end if;
  if p_mode = 'ai' and (select mode <> 'ai' from public.whatsapp_numbers where id = c.number_id) then raise exception 'ASSISTANT_NOT_ALLOWED'; end if; -- only the number's own settings can let it answer alone
  update public.whatsapp_chats set mode = p_mode, needs_person = case when p_mode = 'ai' then false else needs_person end, reason = case when p_mode = 'ai' then '' else reason end where id = c.id;
  perform app.audit(c.tenant_id, 'whatsapp.chat_mode', 'whatsapp_chat', c.id::text, jsonb_build_object('mode', p_mode));
end $$;
create function public.assign_chat(p_chat uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat);
begin
  if p_user is not null and not app.can_answer(c.tenant_id, p_user, c.brand_id) then raise exception 'INVALID_CHAT_ASSIGNEE'; end if;
  if c.assigned_to is not distinct from p_user then return; end if;
  update public.whatsapp_chats set assigned_to = p_user where id = c.id returning * into c;
  if p_user is not null then perform app.notify_chat(c, 'chat_assigned', 'chat-assigned:' || c.id || ':' || extract(epoch from clock_timestamp())::bigint, false); end if;
end $$;
create function public.close_chat(p_chat uuid, p_closed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat);
begin
  update public.whatsapp_chats set status = case when p_closed then 'closed' else 'open' end, needs_person = false, reason = '', waiting = case when p_closed then false else waiting end, draft = '', mode = case when p_closed then null else mode end where id = c.id;
end $$;
create function public.save_chat_tags(p_chat uuid, p_tags text[]) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat); v text[];
begin
  v := array(select distinct lower(trim(t)) from unnest(coalesce(p_tags, '{}')) t where trim(t) <> '' order by 1);
  if cardinality(v) > 10 or exists (select 1 from unnest(v) t where length(t) > 30) then raise exception 'INVALID_CHAT_TAGS'; end if;
  update public.whatsapp_chats set tags = v where id = c.id;
end $$;
create function public.make_chat_lead(p_chat uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat);
begin
  perform app.require_brand(c.tenant_id, 'leads.edit', c.brand_id);
  return app.chat_lead(c.id);
end $$;
/* For a customer who asks us to forget them. Removes the messages for good. */
create function public.delete_chat(p_chat uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat);
begin
  perform app.require_whatsapp_setup(c.tenant_id, c.brand_id);
  delete from public.whatsapp_chats where id = c.id;
  perform app.audit(c.tenant_id, 'whatsapp.chat_deleted', 'whatsapp_chat', c.id::text, '{}');
end $$;

-- ---------------------------------------------------------------- staff: connecting a real number
create function public.admin_connect_whatsapp(p_tenant uuid, p_brand uuid, p_name text, p_phone text, p_phone_number_id text, p_waba_id text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.require_platform('companies.manage');
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if not app.feature_access(p_tenant, 'module.whatsapp') then raise exception 'FEATURE_LOCKED:module.whatsapp' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 or app.phone_key(p_phone) is null or coalesce(p_phone_number_id, '') !~ '^\d{5,30}$' or coalesce(p_waba_id, '') !~ '^\d{5,30}$' then raise exception 'INVALID_NUMBER'; end if;
  if exists (select 1 from public.whatsapp_numbers where phone_number_id = p_phone_number_id) then raise exception 'NUMBER_TAKEN'; end if;
  insert into public.whatsapp_numbers (tenant_id, brand_id, kind, name, phone, phone_number_id, waba_id) values (p_tenant, p_brand, 'cloud', trim(p_name), trim(p_phone), p_phone_number_id, p_waba_id) returning id into v;
  perform app.audit(p_tenant, 'whatsapp.number_connected', 'whatsapp_number', v::text, jsonb_build_object('phone', trim(p_phone)), 'platform_staff');
  return v;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['whatsapp_numbers','whatsapp_chats','whatsapp_messages','whatsapp_quick_replies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('chat_brands','require_whatsapp_setup','open_chat','chat_mode','can_answer','notify_chat','add_reply','hand_over','queue_chat_reply','chat_lead','receive_message','chat_facts'))
       or (n.nspname = 'public' and p.proname in ('receive_whatsapp','whatsapp_delivery','claim_whatsapp_message','finish_whatsapp_message','complete_chat_job','start_whatsapp_practice','save_whatsapp_number','save_quick_reply','delete_quick_reply',
         'write_as_customer','send_chat_reply','add_chat_note','set_chat_mode','assign_chat','close_chat','save_chat_tags','make_chat_lead','delete_chat','admin_connect_whatsapp')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname = 'chat_brands' or (f.nspname = 'public' and f.proname not in ('receive_whatsapp','whatsapp_delivery','claim_whatsapp_message','finish_whatsapp_message','complete_chat_job')) then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy whatsapp_numbers_read on public.whatsapp_numbers for select to authenticated using (brand_id = any ((select app.chat_brands())::uuid[]));
create policy whatsapp_chats_read on public.whatsapp_chats for select to authenticated using (brand_id = any ((select app.chat_brands())::uuid[]));
create policy whatsapp_messages_read on public.whatsapp_messages for select to authenticated using (exists (select 1 from public.whatsapp_chats c where c.id = chat_id));
create policy whatsapp_quick_replies_read on public.whatsapp_quick_replies for select to authenticated using (app.can(tenant_id, 'whatsapp.view') or app.has_support_access(tenant_id));

-- The allowances stay unreleased until a real number has been connected and tested, so nobody is sold more of what can't be used yet.
update public.features set release_status = 'beta', description = 'A shared inbox where the assistant answers from your saved facts and hands over to a person when unsure. Practice chats work today. Real WhatsApp numbers need Meta’s approval first.' where key = 'module.whatsapp';
update public.features set release_status = 'in_development' where key in ('whatsapp_conversations','whatsapp_numbers');

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('practise-whatsapp-chats', 'guides', 'Practise WhatsApp chats', 'Try the shared inbox and the assistant before connecting a real number.', 4, 'You need AI WhatsApp Chatbot in your plan. Practice chats stay inside Vorynto AI. Nothing is sent to WhatsApp.

1. Open AI WhatsApp Chatbot and choose Start practising.
2. Write a message as a customer, such as "What are your delivery charges?".
3. Open the chat and answer it. Saved facts that match are shown beside it.

## Who answers

- People only: your team writes every reply.
- Assistant drafts: it suggests a reply, and a person sends it.
- Assistant answers: it replies by itself, but only from your saved facts. When it isn’t sure, it passes the chat to your team.

An administrator chooses this in Settings. The assistant needs AI to be switched on and uses one AI credit for each reply it writes. Without AI, every chat goes to your team.

## When customers write STOP

Nothing more is sent to them unless they write again.

## The 24-hour rule

WhatsApp lets a business reply freely for 24 hours after a customer’s last message. After that, the reply box closes until they write again.

## Connecting a real number

This needs Meta’s approval and isn’t open to everyone yet. Contact support to ask about it.', true)
on conflict (slug) do nothing;

-- The assistant answers from saved facts, so a plan with WhatsApp but no Command Center may keep them too.
create or replace function app.require_facts(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'brands.edit', p_brand);
  if not app.feature_access(p_tenant, 'module.command_center') and not app.feature_access(p_tenant, 'module.whatsapp') then raise exception 'FEATURE_LOCKED:module.command_center' using errcode = '42501'; end if;
end $$;
