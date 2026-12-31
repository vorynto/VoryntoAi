-- AI voice calling: an assistant for each brand, practice calls, and the rules that decide who may be called.
-- No phone company is connected, so every call here is a practice one and nothing in this file can dial.

create table public.voice_assistants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  status text not null default 'on' check (status in ('on','off')),
  language text not null default 'en' check (language in ('en','ta','hi')),
  greeting text not null check (length(greeting) between 1 and 300),
  questions text[] not null default '{}' check (cardinality(questions) <= 8),
  closing text not null check (length(closing) between 1 and 300),
  max_minutes smallint not null default 5 check (max_minutes between 1 and 15),
  days smallint[] not null default '{1,2,3,4,5,6}' check (days <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(days) between 1 and 7), -- 1 is Monday
  from_hour smallint not null default 10, to_hour smallint not null default 18,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, brand_id),
  check (from_hour >= 10 and to_hour <= 21 and from_hour < to_hour), -- never early or late, whatever a company chooses
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
/* A row here means every call the company makes is stopped. */
create table public.voice_stops (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  stopped_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index voice_stops_by on public.voice_stops (stopped_by) where stopped_by is not null;
create table public.voice_blocks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  phone text not null check (length(phone) <= 30),
  phone_key text not null,
  note text not null default '' check (length(note) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, phone_key)
);
create index voice_blocks_by on public.voice_blocks (created_by) where created_by is not null;
create table public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  assistant_id uuid not null,
  kind text not null default 'practice' check (kind = 'practice'), -- a real call needs its own migration, on purpose
  direction text not null check (direction in ('in','out')),
  lead_id uuid,
  blocked_by text[] not null default '{}', -- why a real call to this lead would have been refused when it started
  status text not null default 'live' check (status in ('live','ended')),
  outcome text check (outcome in ('completed','person','stop','hung_up','too_long')),
  -- The script as it was when the call began, so changing the settings never changes a call under way.
  language text not null, questions text[] not null, closing text not null, max_minutes smallint not null,
  step smallint not null default 1,
  answers jsonb not null default '[]',
  to_follow_up text[] not null default '{}',
  waiting boolean not null default false,
  charged boolean not null default false, -- one AI credit covers the whole call
  last_line bigint,
  seconds numeric not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (tenant_id, id),
  check ((status = 'ended') = (outcome is not null)),
  foreign key (tenant_id, assistant_id) references public.voice_assistants (tenant_id, id) on delete cascade,
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index voice_calls_list on public.voice_calls (tenant_id, created_at desc);
create index voice_calls_assistant on public.voice_calls (assistant_id);
create index voice_calls_brand on public.voice_calls (tenant_id, brand_id);
create index voice_calls_lead on public.voice_calls (tenant_id, lead_id) where lead_id is not null;
create index voice_calls_by on public.voice_calls (created_by) where created_by is not null;
create table public.voice_lines (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  call_id uuid not null,
  who text not null check (who in ('assistant','caller')),
  body text not null check (length(body) between 1 and 2000),
  fact_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (tenant_id, call_id) references public.voice_calls (tenant_id, id) on delete cascade
);
create index voice_lines_call on public.voice_lines (call_id, id);
create trigger voice_assistants_touch before update on public.voice_assistants for each row execute function app.touch_updated_at();
do $$ declare t text; begin
  foreach t in array array['voice_assistants','voice_stops','voice_blocks','voice_calls','voice_lines'] loop
    execute format('create trigger %1$s_lock_tenant before update on public.%1$s for each row execute function app.lock_tenant_id()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
create policy voice_assistants_read on public.voice_assistants for select to authenticated using (app.can(tenant_id, 'calls.view', brand_id) or app.has_support_access(tenant_id));
create policy voice_calls_read on public.voice_calls for select to authenticated using (app.can(tenant_id, 'calls.view', brand_id) or app.has_support_access(tenant_id));
create policy voice_lines_read on public.voice_lines for select to authenticated using (exists (select 1 from public.voice_calls c where c.id = call_id));
create policy voice_stops_read on public.voice_stops for select to authenticated using (app.can(tenant_id, 'calls.view') or app.has_support_access(tenant_id));
create policy voice_blocks_read on public.voice_blocks for select to authenticated using (app.can(tenant_id, 'calls.view') or app.has_support_access(tenant_id));
alter table public.ai_jobs drop constraint ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply','ads.write','video.write','video.render','call.turn'));

-- ---------------------------------------------------------------- the rules
create function app.require_calls(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'calls.manage', p_brand);
  if not app.feature_access(p_tenant, 'module.voice') then raise exception 'FEATURE_LOCKED:module.voice' using errcode = '42501'; end if;
end $$;
/* Everything that stands in the way of calling this lead. Only an empty list may ever be dialled. Unknown consent is not consent. */
create function app.call_blockers(a public.voice_assistants, l public.leads, p_at timestamptz) returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[
    case when exists (select 1 from public.voice_stops s where s.tenant_id = a.tenant_id) then 'stopped' end,
    case when a.status = 'off' then 'off' end,
    case when l.phone_key is null then 'no_phone' end,
    case when exists (select 1 from public.voice_blocks b where b.tenant_id = a.tenant_id and b.phone_key = l.phone_key) then 'blocked' end,
    case when l.consent = 'declined' then 'declined' when l.consent <> 'granted' then 'no_consent' end,
    case when not (extract(isodow from p_at at time zone 'Asia/Kolkata')::smallint = any (a.days) and extract(hour from p_at at time zone 'Asia/Kolkata') >= a.from_hour and extract(hour from p_at at time zone 'Asia/Kolkata') < a.to_hour) then 'hours' end], null)
$$;

-- ---------------------------------------------------------------- the conversation
/* Fixed words of ours. The first one is always spoken and can't be switched off: people are told they are talking to a machine. */
create function app.call_words(p_language text, p_key text) returns text language sql immutable set search_path = '' as $$
  select v from (values
    ('en','machine','This is an automated assistant.'), ('en','help','How can we help you?'), ('en','noted','I’ve noted that, and someone from our team will call you about it.'), ('en','else','Is there anything else?'),
    ('en','person','Of course. Someone from our team will call you.'), ('en','stop','Understood. We won’t call you again.'), ('en','long','We’re out of time. Someone from our team will call you.'),
    ('ta','machine','இது ஒரு தானியங்கி உதவியாளர்.'), ('ta','help','உங்களுக்கு எப்படி உதவலாம்?'), ('ta','noted','குறித்துக்கொண்டேன். எங்கள் குழுவில் ஒருவர் இதுபற்றி உங்களை அழைப்பார்.'), ('ta','else','வேறு ஏதேனும் உதவி வேண்டுமா?'),
    ('ta','person','சரி. எங்கள் குழுவில் ஒருவர் உங்களை அழைப்பார்.'), ('ta','stop','புரிந்தது. இனி உங்களை அழைக்க மாட்டோம்.'), ('ta','long','நேரம் முடிந்துவிட்டது. எங்கள் குழுவில் ஒருவர் உங்களை அழைப்பார்.'),
    ('hi','machine','यह एक स्वचालित सहायक है।'), ('hi','help','हम आपकी क्या मदद कर सकते हैं?'), ('hi','noted','मैंने लिख लिया है। हमारी टीम से कोई आपको इस बारे में फ़ोन करेगा।'), ('hi','else','क्या और कोई मदद चाहिए?'),
    ('hi','person','ठीक है। हमारी टीम से कोई आपको फ़ोन करेगा।'), ('hi','stop','समझ गए। हम आपको दोबारा फ़ोन नहीं करेंगे।'), ('hi','long','समय पूरा हो गया है। हमारी टीम से कोई आपको फ़ोन करेगा।')) w(l, k, v) where l = p_language and k = p_key
$$;
/* Adds what was said and how long it takes to say: about 14 letters a second. */
create function app.call_say(p_call uuid, p_who text, p_body text, p_facts uuid[]) returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.voice_lines (tenant_id, call_id, who, body, fact_ids) select tenant_id, id, p_who, left(p_body, 2000), coalesce(p_facts, '{}') from public.voice_calls where id = p_call returning id into v;
  update public.voice_calls set last_line = v, seconds = seconds + greatest(1, round(length(p_body) / 14.0, 1)) where id = p_call;
  return v;
end $$;
create function app.end_call(p_call uuid, p_outcome text) returns void language plpgsql security definer set search_path = '' as $$
declare j uuid;
begin
  update public.voice_calls set status = 'ended', outcome = p_outcome, waiting = false, ended_at = now() where id = p_call and status = 'live';
  for j in select id from public.ai_jobs where entity_id = p_call and kind = 'call.turn' and status in ('queued','running') loop perform app.finish_job(j, 'cancelled', null); end loop;
end $$;
/* The assistant's turn. It answers what was asked, then says the next question of the script or ends the call. */
create function app.call_turn(p_call uuid, p_wants text, p_answered boolean, p_asked boolean, p_reply text, p_facts uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls; v_heard text; v_say text := ''; v_step int; v_end boolean := false;
begin
  select * into c from public.voice_calls where id = p_call for update;
  select body into v_heard from public.voice_lines where id = c.last_line;
  update public.voice_calls set waiting = false where id = c.id;
  if p_wants in ('person','stop') then
    if p_wants = 'person' then update public.voice_calls set to_follow_up = to_follow_up || v_heard where id = c.id; end if;
    perform app.call_say(c.id, 'assistant', app.call_words(c.language, p_wants), null); perform app.end_call(c.id, p_wants); return;
  end if;
  v_step := c.step;
  if p_answered and v_step <= cardinality(c.questions) then
    -- The caller's own words are kept. Nothing is guessed or tidied.
    update public.voice_calls set answers = answers || jsonb_build_object('question', c.questions[v_step], 'answer', v_heard), step = step + 1 where id = c.id; v_step := v_step + 1;
  end if;
  if p_asked then
    if coalesce(p_reply, '') <> '' then v_say := p_reply;
    else v_say := app.call_words(c.language, 'noted'); update public.voice_calls set to_follow_up = to_follow_up || v_heard where id = c.id; end if;
  end if;
  if c.seconds > c.max_minutes * 60 then
    perform app.call_say(c.id, 'assistant', concat_ws(' ', nullif(v_say, ''), app.call_words(c.language, 'long')), p_facts); perform app.end_call(c.id, 'too_long'); return;
  end if;
  if p_wants = 'end' then v_end := true; v_say := concat_ws(' ', nullif(v_say, ''), c.closing);
  elsif v_step <= cardinality(c.questions) then v_say := concat_ws(' ', nullif(v_say, ''), c.questions[v_step]);
  elsif p_asked then v_say := v_say || ' ' || app.call_words(c.language, 'else');
  else v_end := true; v_say := c.closing; end if;
  perform app.call_say(c.id, 'assistant', v_say, p_facts);
  if v_end then perform app.end_call(c.id, 'completed'); end if;
end $$;
/* Without AI the script still runs. A question can't be answered then, so it's noted for the team. */
create function app.call_turn_by_rules(p_call uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls; v text; v_wants text := 'continue'; v_asked boolean; v_open boolean;
begin
  select * into c from public.voice_calls where id = p_call for update;
  select trim(both ' .!,"''' from lower(regexp_replace(replace(body, '’', ''''), '\s+', ' ', 'g'))) into v from public.voice_lines where id = c.last_line;
  v_open := c.step <= cardinality(c.questions);
  if v ~ '^(please )?(stop|stop calling|do not call|don''?t call)( me)?( again| any ?more| ever)?( please)?$' or v ~ '(stop calling me|(do not|don''?t|never) call me (again|any ?more)|remove my number)' or v in ('அழைக்க வேண்டாம்','फ़ोन मत करो','फोन मत करो','कॉल मत करो','फ़ोन मत कीजिए','कॉल मत कीजिए') then v_wants := 'stop';
  elsif v ~ '(speak|talk) (to|with) (a |an |some)?(real )?(person|human|one|someone|agent|manager)' or v in ('person','human','agent','operator','நபர்','व्यक्ति') then v_wants := 'person';
  elsif v ~ '^(ok |okay |no |thanks |thank you )?(bye|goodbye|good bye)( bye)?$' then v_wants := 'end'; end if;
  v_asked := v_wants = 'continue' and (v ~ '\?' or v ~ '^(what|how|when|where|which|why|who|do you|can i|can you|could you|is there|is it|are you|are there|will you|does|did)\M'
    or (not v_open and v !~ '^(no|nope|nothing|no thanks|no thank you|thanks|thank you|that''?s all|ok|okay|இல்லை|நன்றி|नहीं|धन्यवाद)\M' and v not in ('இல்லை','நன்றி','नहीं','धन्यवाद')));
  perform app.call_turn(c.id, v_wants, v_open and v_wants = 'continue' and not v_asked, v_asked, '', null);
end $$;
/* Up to 15 facts for what was just said. Words in another language match none, so then the newest are offered. */
create function app.call_facts(c public.voice_calls) returns uuid[] language sql stable security definer set search_path = '' as $$
  with q as (select app.facts_for(c.tenant_id, c.brand_id, (select body from public.voice_lines where id = c.last_line)) ids)
  select case when q.ids <> '{}' then q.ids else array(select f.id from public.knowledge_facts f where f.tenant_id = c.tenant_id and (f.brand_id is null or f.brand_id = c.brand_id) order by f.updated_at desc limit 15) end from q
$$;
create function public.complete_call_turn(p_job uuid, p_token uuid, p_wants text, p_answered boolean, p_asked boolean, p_reply text, p_facts uuid[], p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; c public.voice_calls; v_facts uuid[];
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'call.turn' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  if j.reservation_id is not null then perform public.consume_usage(j.reservation_id, case when p_made_with = 'none' then 0 end); end if;
  perform app.finish_job(j.id, 'succeeded', null);
  select * into c from public.voice_calls where id = j.entity_id for update;
  if not found or c.status <> 'live' or not c.waiting or c.last_line is distinct from (j.input ->> 'upto')::bigint then return true; end if;
  if p_made_with = 'none' then perform app.call_turn_by_rules(c.id); return true; end if;
  if j.reservation_id is not null then update public.voice_calls set charged = true where id = c.id; end if;
  v_facts := array(select id from public.knowledge_facts where id = any (coalesce(p_facts, '{}')) and tenant_id = c.tenant_id and (brand_id is null or brand_id = c.brand_id));
  -- An answer needs a saved fact behind it. Without one the question is noted for the team.
  perform app.call_turn(c.id, case when p_wants in ('person','stop','end') then p_wants else 'continue' end, coalesce(p_answered, false), coalesce(p_asked, false), case when v_facts <> '{}' then left(trim(p_reply), 1000) end, case when p_asked then v_facts end);
  return true;
end $$;

-- ---------------------------------------------------------------- people: practising
create function public.start_practice_call(p_assistant uuid, p_direction text, p_lead uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.voice_assistants; l public.leads; v uuid;
begin
  select * into a from public.voice_assistants where id = p_assistant for update;
  if not found or not app.is_member(a.tenant_id) or not app.can_access_brand(a.tenant_id, a.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_calls(a.tenant_id, a.brand_id);
  if p_direction is null or p_direction not in ('in','out') then raise exception 'INVALID_CALL'; end if;
  if (select count(*) from public.voice_calls where assistant_id = a.id) >= 100 then raise exception 'TOO_MANY_PRACTICE_CALLS'; end if;
  if p_direction = 'out' and p_lead is not null then
    l := app.open_lead(p_lead, 'leads.view');
    if l.tenant_id <> a.tenant_id or l.brand_id <> a.brand_id then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  insert into public.voice_calls (tenant_id, brand_id, assistant_id, direction, lead_id, blocked_by, language, questions, closing, max_minutes, created_by)
    values (a.tenant_id, a.brand_id, a.id, p_direction, l.id, case when l.id is not null then app.call_blockers(a, l, now()) else '{}' end, a.language, a.questions, a.closing, a.max_minutes, auth.uid()) returning id into v;
  perform app.call_say(v, 'assistant', concat_ws(' ', a.greeting, app.call_words(a.language, 'machine'), coalesce(a.questions[1], app.call_words(a.language, 'help'))), null);
  return v;
end $$;
create function app.open_call(p_call uuid) returns public.voice_calls language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls;
begin
  select * into c from public.voice_calls where id = p_call for update;
  if not found or not app.is_member(c.tenant_id) or not app.can_access_brand(c.tenant_id, c.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_calls(c.tenant_id, c.brand_id);
  return c;
end $$;
/* Plays the caller. p_seen is the last line on their screen, so a double click can't speak twice. */
create function public.speak_as_caller(p_call uuid, p_text text, p_seen bigint) returns void language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls := app.open_call(p_call); r jsonb; v uuid := gen_random_uuid(); v_slow uuid; v_text text := trim(coalesce(p_text, ''));
begin
  if c.status <> 'live' then raise exception 'CALL_ENDED'; end if;
  if length(v_text) not between 1 and 500 then raise exception 'INVALID_CALL_WORDS'; end if;
  if c.last_line is distinct from p_seen then raise exception 'CALL_MOVED_ON'; end if;
  if c.waiting then
    -- Nobody waits long on a phone. After half a minute the script carries on without AI.
    select id into v_slow from public.ai_jobs where entity_id = c.id and kind = 'call.turn' and status in ('queued','running') and created_at < now() - interval '30 seconds';
    if v_slow is null then raise exception 'CALL_THINKING'; end if;
    perform app.finish_job(v_slow, 'cancelled', null);
  end if;
  c.last_line := app.call_say(c.id, 'caller', v_text, null);
  if v_slow is null and exists (select 1 from app.usable_providers(c.tenant_id)) then
    if not c.charged then r := public.reserve_usage(c.tenant_id, 'ai_credits', 1, 'job:' || v, 3600); end if;
    if c.charged or (r ->> 'ok')::boolean then
      insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, reservation_id, idempotency_key, input) values (v, c.tenant_id, c.brand_id, 'call.turn', c.id, (r ->> 'reservation_id')::uuid, 'call:' || v, jsonb_build_object('upto', c.last_line));
      update public.voice_calls set waiting = true where id = c.id; return;
    end if;
  end if;
  perform app.call_turn_by_rules(c.id);
end $$;
create function public.hang_up(p_call uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls := app.open_call(p_call);
begin perform app.end_call(c.id, 'hung_up'); end $$;
create function public.delete_practice_call(p_call uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.voice_calls := app.open_call(p_call);
begin perform app.end_call(c.id, 'hung_up'); delete from public.voice_calls where id = c.id; end $$;

-- ---------------------------------------------------------------- people: setting up
create function public.save_voice_assistant(p_tenant uuid, p_brand uuid, p_on boolean, p_language text, p_greeting text, p_questions text[], p_closing text, p_max_minutes int, p_days int[], p_from int, p_to int) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; v_questions text[] := array(select trim(q) from unnest(coalesce(p_questions, '{}')) with ordinality x(q, n) where trim(q) <> '' order by n);
begin
  perform app.require_calls(p_tenant, p_brand);
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if length(trim(coalesce(p_greeting, ''))) not between 1 and 300 or length(trim(coalesce(p_closing, ''))) not between 1 and 300 or p_language is null or p_language not in ('en','ta','hi') or p_max_minutes is null or p_max_minutes not between 1 and 15 then raise exception 'INVALID_ASSISTANT'; end if;
  if cardinality(v_questions) > 8 or exists (select 1 from unnest(v_questions) q where length(q) > 200) then raise exception 'INVALID_CALL_QUESTIONS'; end if;
  if p_from is null or p_to is null or p_from < 10 or p_to > 21 or p_from >= p_to or cardinality(coalesce(p_days, '{}')) not between 1 and 7 or not p_days <@ array[1,2,3,4,5,6,7] then raise exception 'INVALID_CALL_HOURS'; end if;
  insert into public.voice_assistants (tenant_id, brand_id, status, language, greeting, questions, closing, max_minutes, days, from_hour, to_hour)
    values (p_tenant, p_brand, case when p_on then 'on' else 'off' end, p_language, trim(p_greeting), v_questions, trim(p_closing), p_max_minutes, p_days, p_from, p_to)
    on conflict (tenant_id, brand_id) do update set status = excluded.status, language = excluded.language, greeting = excluded.greeting, questions = excluded.questions, closing = excluded.closing, max_minutes = excluded.max_minutes, days = excluded.days, from_hour = excluded.from_hour, to_hour = excluded.to_hour returning id into v;
  perform app.audit(p_tenant, 'voice.assistant_changed', 'voice_assistant', v::text, jsonb_build_object('on', p_on));
  return v;
end $$;
create function public.stop_all_calls(p_tenant uuid, p_stop boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_calls(p_tenant, null);
  if p_stop then insert into public.voice_stops (tenant_id, stopped_by) values (p_tenant, auth.uid()) on conflict do nothing; else delete from public.voice_stops where tenant_id = p_tenant; end if;
  perform app.audit(p_tenant, case when p_stop then 'voice.stopped' else 'voice.resumed' end, 'tenant', p_tenant::text, '{}');
end $$;
create function public.block_number(p_tenant uuid, p_phone text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare v text := app.phone_key(p_phone);
begin
  perform app.require_calls(p_tenant, null);
  if v is null or length(trim(p_phone)) > 30 then raise exception 'INVALID_PHONE'; end if; if length(trim(coalesce(p_note, ''))) > 200 then raise exception 'INVALID_CALL_WORDS'; end if;
  insert into public.voice_blocks (tenant_id, phone, phone_key, note, created_by) values (p_tenant, trim(p_phone), v, trim(coalesce(p_note, '')), auth.uid()) on conflict (tenant_id, phone_key) do nothing;
  if found then perform app.audit(p_tenant, 'voice.number_blocked', 'tenant', p_tenant::text, '{}'); end if;
end $$;
create function public.unblock_number(p_tenant uuid, p_block uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_calls(p_tenant, null);
  delete from public.voice_blocks where id = p_block and tenant_id = p_tenant;
  if found then perform app.audit(p_tenant, 'voice.number_unblocked', 'tenant', p_tenant::text, '{}'); end if;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('require_calls','call_blockers','call_words','call_say','end_call','call_turn','call_turn_by_rules','call_facts','open_call'))
       or (n.nspname = 'public' and p.proname in ('complete_call_turn','start_practice_call','speak_as_caller','hang_up','delete_practice_call','save_voice_assistant','stop_all_calls','block_number','unblock_number')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'complete_call_turn' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- Minutes stay unreleased until a phone line exists, so nobody is sold what can't be used yet.
update public.features set release_status = 'beta', description = 'Write what your phone assistant says and asks, and practise calls with it. It answers from your saved facts. Real phone calls aren’t connected yet.' where key = 'module.voice';
update public.features set release_status = 'in_development' where key = 'calling_minutes';
insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('practise-phone-calls', 'guides', 'Practise phone calls', 'Write what your phone assistant says, then play the caller.', 5, 'You need AI Voice Calling in your plan. No phone company is connected yet, so nobody is called and no phone rings. Practice calls show you how the assistant would sound.

1. Open AI Voice Calling and choose a brand.
2. Write the greeting, up to eight questions to ask, and how the call ends.
3. Choose Someone calls you, or The assistant calls someone.
4. Type what the caller says. Switch on Read aloud to hear the assistant.

## What the assistant does

- It always says it’s automated. This can’t be switched off.
- It asks your questions in order and keeps the caller’s own words.
- With AI switched on, it also answers questions from your saved facts. One AI credit covers the whole call.
- Without AI, it follows your questions and notes anything it’s asked for your team.
- When someone asks for a person, or asks not to be called again, the call ends politely.

## Who may be called

When you practise a call to a lead, the page says whether a real call would be allowed. A lead must have agreed to be contacted, must not be on your do-not-call list, and can only be called in the hours you choose. No calls are made before 10 am or after 9 pm.

Stop all calls switches every outgoing call off at once.', true)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- changed from the videos version: the assistant's turns in a call
CREATE OR REPLACE FUNCTION app.finish_job(p_job uuid, p_status text, p_error text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    elsif j.kind = 'call.turn' then
      if p_status = 'failed' and exists (select 1 from public.voice_calls c where c.id = j.entity_id and c.status = 'live' and c.waiting) then perform app.call_turn_by_rules(j.entity_id); end if;
    elsif j.kind = 'ads.write' then
      -- The customer's own words are already in the plan, so there is always something to edit.
      update public.ad_plans set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
    elsif j.kind = 'video.write' then
      update public.videos set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
    elsif j.kind = 'video.render' then
      if (select video_reservation_id from public.video_renders where id = j.entity_id) is not null then perform public.release_usage((select video_reservation_id from public.video_renders where id = j.entity_id)); end if;
      update public.video_renders set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error, finished_at = now() where id = j.entity_id and status = 'making';
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_ai_job(p_worker text, p_lease_seconds integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.ai_jobs; r record; v_busy text[];
begin
  -- A worker that died holds a lease that runs out. Its job is retried, then given up and refunded.
  for r in select * from public.ai_jobs where status = 'running' and locked_until < now() for update skip locked loop
    if r.attempts >= r.max_attempts then perform app.finish_job(r.id, 'failed', 'worker_lost');
    else update public.ai_jobs set status = 'queued', lock_token = null, locked_until = null where id = r.id; end if;
  end loop;
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - case when kind = 'call.turn' then interval '1 minute' when kind = 'whatsapp.reply' then interval '10 minutes' else interval '12 hours' end for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- Website checks take minutes and videos take most of a machine. One of each per worker at a time, so posters and captions never wait behind them.
  select coalesce(array_agg(x.kind), '{}') into v_busy from (select kind from public.ai_jobs where kind in ('site.check','video.render') and status = 'running' group by kind
    having count(*) >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'))) x;
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and kind <> all (v_busy) order by (kind = 'call.turn') desc, (kind = 'whatsapp.reply') desc, run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'call.turn' then 'module.voice' when 'ads.write' then 'module.' || (j.input ->> 'platform') when 'video.write' then 'module.video_studio' when 'video.render' then 'module.video_studio' else 'module.poster_design' end);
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
    -- Everything a video is made from, with where the finished file goes.
    'media', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'mime', a.mime, 'path', a.storage_path)), '[]') from public.brand_assets a
             where j.kind = 'video.render' and a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.status = 'ready' and a.id = any (app.video_assets(j.input -> 'document'))),
    'save_to', (select vr.storage_path from public.video_renders vr where j.kind = 'video.render' and vr.id = j.entity_id),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'name', c.name, 'max', c.max_length) order by c.sort_order), '[]')
             from public.social_channels c where j.input -> 'channels' ? c.key),
    'facts', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'title', f.title, 'body', f.body)), '[]') from public.commands c join public.knowledge_facts f on f.id = any (c.fact_ids) where j.kind = 'command.plan' and c.id = j.entity_id),
    -- The last messages, without the customer's name or number, and the facts that share words with what they last asked.
    'chat', case when j.kind = 'whatsapp.reply' then jsonb_build_object(
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('from', case author when 'customer' then 'customer' when 'person' then 'team' else 'assistant' end, 'text', left(body, 1000)) order by id), '[]')
        from (select * from public.whatsapp_messages where chat_id = j.entity_id and author <> 'note' and kind = 'text' order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.chat_facts(j.entity_id)))) end,
    -- What was said, and the question the caller may be answering. Never who they are.
    'call', (select jsonb_build_object('question', c.questions[c.step], 'language', c.language,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('from', m.who, 'text', m.body) order by m.id), '[]') from (select * from public.voice_lines where call_id = c.id order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.call_facts(c)))) from public.voice_calls c where j.kind = 'call.turn' and c.id = j.entity_id),
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'command.plan' or j.reservation_id is not null));
end $function$
;

CREATE OR REPLACE FUNCTION app.require_facts(p_tenant uuid, p_brand uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform app.require_brand(p_tenant, 'brands.edit', p_brand);
  if not app.feature_access(p_tenant, 'module.command_center') and not app.feature_access(p_tenant, 'module.whatsapp') and not app.feature_access(p_tenant, 'module.voice') then raise exception 'FEATURE_LOCKED:module.command_center' using errcode = '42501'; end if;
end $function$
;

