-- AI Command Center: facts a company saves about its business, requests in plain words, and plans that wait for a person.

-- ---------------------------------------------------------------- facts
-- Who may change them: the people who look after the brand guide.
create table public.knowledge_facts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid, -- null: true for every brand
  kind text not null check (kind in ('product','service','price','question','policy','other')),
  title text not null check (length(title) between 1 and 160),
  body text not null check (length(body) between 1 and 2000),
  source text not null default '' check (length(source) <= 200),
  checked_at timestamptz not null default now(), -- when someone last said it is right
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  words tsvector generated always as (setweight(to_tsvector('english', title), 'A') || to_tsvector('english', body)) stored,
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index knowledge_facts_tenant_idx on public.knowledge_facts (tenant_id, brand_id, title);
create index knowledge_facts_words_idx on public.knowledge_facts using gin (words);
create trigger knowledge_facts_touch before update on public.knowledge_facts for each row execute function app.touch_updated_at();
create trigger knowledge_facts_lock_tenant before update on public.knowledge_facts for each row execute function app.lock_tenant_id();

create function app.require_facts(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'brands.edit', p_brand);
  if not app.feature_access(p_tenant, 'module.command_center') then raise exception 'FEATURE_LOCKED:module.command_center' using errcode = '42501'; end if;
end $$;
create function app.open_fact(p_fact uuid) returns public.knowledge_facts language plpgsql security definer set search_path = '' as $$
declare f public.knowledge_facts;
begin
  select * into f from public.knowledge_facts where id = p_fact for update;
  if not found or not app.is_member(f.tenant_id) or (f.brand_id is not null and not app.can_access_brand(f.tenant_id, f.brand_id)) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_facts(f.tenant_id, f.brand_id);
  return f;
end $$;
create function public.save_fact(p_tenant uuid, p_fact uuid, p_brand uuid, p_kind text, p_title text, p_body text, p_source text) returns uuid language plpgsql security definer set search_path = '' as $$
declare f public.knowledge_facts; v_title text := trim(coalesce(p_title, '')); v_body text := trim(coalesce(p_body, ''));
begin
  if p_fact is not null then f := app.open_fact(p_fact); if f.tenant_id <> p_tenant then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; end if;
  perform app.require_facts(p_tenant, p_brand);
  if p_brand is not null and not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if length(v_title) not between 1 and 160 or length(v_body) not between 1 and 2000 then raise exception 'INVALID_FACT'; end if;
  if p_fact is null then
    if (select count(*) from public.knowledge_facts where tenant_id = p_tenant) >= 1000 then raise exception 'TOO_MANY_FACTS'; end if;
    insert into public.knowledge_facts (tenant_id, brand_id, kind, title, body, source, created_by, updated_by) values (p_tenant, p_brand, p_kind, v_title, v_body, trim(coalesce(p_source, '')), auth.uid(), auth.uid()) returning * into f;
  else
    update public.knowledge_facts set brand_id = p_brand, kind = p_kind, title = v_title, body = v_body, source = trim(coalesce(p_source, '')), checked_at = now(), updated_by = auth.uid() where id = f.id;
  end if;
  perform app.audit(p_tenant, case when p_fact is null then 'fact.added' else 'fact.changed' end, 'fact', f.id::text, jsonb_build_object('name', v_title));
  return f.id;
end $$;
create function public.confirm_fact(p_fact uuid) returns void language plpgsql security definer set search_path = '' as $$
declare f public.knowledge_facts := app.open_fact(p_fact);
begin
  update public.knowledge_facts set checked_at = now(), updated_by = auth.uid() where id = f.id;
end $$;
create function public.delete_fact(p_fact uuid) returns void language plpgsql security definer set search_path = '' as $$
declare f public.knowledge_facts := app.open_fact(p_fact);
begin
  delete from public.knowledge_facts where id = f.id;
  perform app.audit(f.tenant_id, 'fact.deleted', 'fact', f.id::text, jsonb_build_object('name', f.title));
end $$;
/* The few facts that share words with a request, best first. Nothing else about the company's facts is sent anywhere. */
create function app.facts_for(p_tenant uuid, p_brand uuid, p_text text) returns uuid[] language sql stable security definer set search_path = '' as $$
  with q as (select string_agg('''' || replace(replace(x.lexeme, '\', '\\'), '''', '''''') || '''', ' | ')::tsquery t from unnest(to_tsvector('english', p_text)) x)
  select coalesce(array_agg(id order by r desc, title), '{}') from (
    select f.id, f.title, ts_rank(f.words, q.t) r from public.knowledge_facts f, q where f.tenant_id = p_tenant and (f.brand_id is null or f.brand_id = p_brand) and f.words @@ q.t order by r desc, f.title limit 10) x
$$;

-- ---------------------------------------------------------------- requests and plans
create table public.commands (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  request text not null check (length(request) between 3 and 2000),
  status text not null default 'planning' check (status in ('planning','ready','done','failed','cancelled')),
  reply text not null default '' check (length(reply) <= 2000),
  made_with text not null default '',
  fact_ids uuid[] not null default '{}',
  -- What was asked for that a plan cannot do: the page explains each one and where to go instead.
  elsewhere text[] not null default '{}' check (elsewhere <@ array['poster','post','task','calendar','site_check','ads','video','whatsapp','voice','email','landing_page','leads','report']),
  version int not null default 1,
  failure text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index commands_recent_idx on public.commands (tenant_id, created_at desc);
create trigger commands_touch before update on public.commands for each row execute function app.touch_updated_at();
create trigger commands_lock_tenant before update on public.commands for each row execute function app.lock_tenant_id();
create table public.command_steps (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  command_id uuid not null,
  position int not null,
  kind text not null check (kind in ('poster','post','task','calendar','site_check')),
  title text not null check (length(title) between 1 and 160),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 14000),
  status text not null default 'proposed' check (status in ('proposed','skipped','done')),
  result_id uuid, -- the poster, post, task, calendar entry or website check it became
  error text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  check ((status = 'done') = (result_id is not null)),
  unique (command_id, position),
  foreign key (tenant_id, command_id) references public.commands (tenant_id, id) on delete cascade
);
create trigger command_steps_lock_tenant before update on public.command_steps for each row execute function app.lock_tenant_id();
alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan'));

create function app.sees_command(p_tenant uuid, p_brand uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select (app.has_permission(p_tenant, 'agents.execute') and app.can_access_brand(p_tenant, p_brand)) or app.has_support_access(p_tenant)
$$;
/* What this person could do themselves for this brand. A plan never offers more than that. */
create function app.command_kinds(p_tenant uuid, p_brand uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k), '{}') from (values ('poster', 'creative.edit'), ('post', 'social.edit'), ('task', 'tasks.edit'), ('calendar', 'tasks.edit'), ('site_check', 'seo.manage')) v(k, p) where app.can(p_tenant, p, p_brand)
$$;
create function app.open_command(p_command uuid) returns public.commands language plpgsql security definer set search_path = '' as $$
declare c public.commands;
begin
  select * into c from public.commands where id = p_command for update;
  if not found or not app.is_member(c.tenant_id) or not app.can_access_brand(c.tenant_id, c.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(c.tenant_id, 'agents.execute', c.brand_id);
  return c;
end $$;

create function public.request_command(p_tenant uuid, p_brand uuid, p_request text, p_idempotency_key text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; v_job uuid := gen_random_uuid(); v_text text := trim(coalesce(p_request, '')); r jsonb;
begin
  perform app.require_brand(p_tenant, 'agents.execute', p_brand);
  if (select release_status from public.features where key = 'module.command_center') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if length(v_text) not between 3 and 2000 then raise exception 'INVALID_REQUEST'; end if;
  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  select entity_id into v from public.ai_jobs where tenant_id = p_tenant and idempotency_key = p_idempotency_key and kind = 'command.plan';
  if found then return v; end if;
  if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
  insert into public.commands (tenant_id, brand_id, request, fact_ids, created_by) values (p_tenant, p_brand, v_text, app.facts_for(p_tenant, p_brand, v_text), auth.uid()) returning id into v;
  -- Without a credit the plan is still made, by rules.
  r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
    values (v_job, p_tenant, p_brand, 'command.plan', v, jsonb_build_object('request', v_text, 'can', to_jsonb(app.command_kinds(p_tenant, p_brand))), (r ->> 'reservation_id')::uuid, p_idempotency_key, auth.uid());
  perform app.audit(p_tenant, 'command.requested', 'command', v::text, '{}');
  return v;
end $$;

/* Only details that were never approved can change, so what runs is what the person saw. */
create function app.change_step(p_step uuid, p_version int) returns public.command_steps language plpgsql security definer set search_path = '' as $$
declare s public.command_steps; c public.commands;
begin
  select * into s from public.command_steps where id = p_step;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  c := app.open_command(s.command_id);
  if c.status <> 'ready' then raise exception 'COMMAND_CLOSED'; end if;
  if c.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  select * into s from public.command_steps where id = p_step for update;
  if s.status = 'done' then raise exception 'COMMAND_CLOSED'; end if;
  update public.commands set version = version + 1 where id = c.id;
  return s;
end $$;
create function public.save_command_step(p_step uuid, p_version int, p_title text, p_details jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare s public.command_steps := app.change_step(p_step, p_version);
begin
  if length(trim(coalesce(p_title, ''))) not between 1 and 160 or jsonb_typeof(p_details) is distinct from 'object' or octet_length(p_details::text) > 14000 then raise exception 'INVALID_STEP'; end if;
  update public.command_steps set title = trim(p_title), details = p_details, error = null where id = s.id;
end $$;
create function public.skip_command_step(p_step uuid, p_version int, p_skip boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s public.command_steps := app.change_step(p_step, p_version);
begin
  update public.command_steps set status = case when coalesce(p_skip, true) then 'skipped' else 'proposed' end, error = null, decided_by = auth.uid(), decided_at = now() where id = s.id;
end $$;

/* Does one step through the same function a person would use, so permission, plan, limits and approval rules are all checked again. */
create function app.run_step(c public.commands, s public.command_steps) returns uuid language plpgsql security definer set search_path = '' as $$
declare d jsonb := s.details; v uuid; v_key text := 'command-step:' || s.id;
begin
  if s.kind = 'poster' then return public.request_poster(c.tenant_id, c.brand_id, null, left(s.title, 80), d -> 'brief', d ->> 'format', v_key);
  elsif s.kind = 'post' then
    return public.request_post(c.tenant_id, c.brand_id, null, s.title, d -> 'brief', array(select jsonb_array_elements_text(d -> 'channels')), null, null, null, (d ->> 'at')::timestamptz, v_key);
  elsif s.kind = 'task' then return public.save_task(c.tenant_id, null, 0, c.brand_id, s.title, d ->> 'details', coalesce(d ->> 'priority', 'normal'), (d ->> 'due')::date, 'none', auth.uid(), null);
  elsif s.kind = 'calendar' then return public.save_calendar_entry(c.tenant_id, null, c.brand_id, d ->> 'kind', s.title, d ->> 'notes', (d ->> 'from')::date, (d ->> 'to')::date);
  end if;
  select id into v from public.sites where tenant_id = c.tenant_id and brand_id = c.brand_id order by created_at limit 1;
  if not found then raise exception 'SITE_REQUIRED'; end if;
  return public.request_site_check(v);
end $$;
/* The approval. p_version proves the person saw this exact plan. A step that can't be done says why and stays; the others go ahead. */
create function public.run_command(p_command uuid, p_version int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.commands := app.open_command(p_command); s public.command_steps; v uuid; n int := 0; bad int := 0;
begin
  if c.status = 'done' then return jsonb_build_object('started', 0, 'problems', 0); end if;
  if c.status <> 'ready' then raise exception 'COMMAND_CLOSED'; end if;
  if c.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  for s in select * from public.command_steps where command_id = c.id and status = 'proposed' order by position for update loop
    begin
      v := app.run_step(c, s);
      update public.command_steps set status = 'done', result_id = v, error = null, decided_by = auth.uid(), decided_at = now() where id = s.id;
      n := n + 1;
    exception
      when raise_exception or insufficient_privilege or no_data_found then
        if sqlerrm !~ '^[A-Z_]+(:[a-z_.:]*)?$' then raise; end if; -- only our own coded errors are shown to people
        update public.command_steps set error = sqlerrm where id = s.id; bad := bad + 1;
      when check_violation or not_null_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
        update public.command_steps set error = 'INVALID_STEP' where id = s.id; bad := bad + 1;
    end;
  end loop;
  -- The version moves on, so pressing the button twice in two windows is caught rather than repeated.
  update public.commands set version = version + 1, status = case when bad = 0 then 'done' else status end where id = c.id;
  if n > 0 then perform app.audit(c.tenant_id, 'command.approved', 'command', c.id::text, jsonb_build_object('steps', n)); end if;
  return jsonb_build_object('started', n, 'problems', bad);
end $$;
create function public.cancel_command(p_command uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.commands; v uuid;
begin
  -- Job before request, the same order the worker uses.
  select id into v from public.ai_jobs where entity_id = p_command and kind = 'command.plan' and status in ('queued','running') for update;
  c := app.open_command(p_command);
  if c.status not in ('planning','ready') then raise exception 'NOT_CANCELLABLE'; end if;
  if v is not null then perform app.finish_job(v, 'cancelled', 'cancelled'); end if;
  update public.command_steps set status = 'skipped', decided_by = auth.uid(), decided_at = now() where command_id = c.id and status = 'proposed';
  update public.commands set status = case when exists (select 1 from public.command_steps where command_id = c.id and status = 'done') then 'done' else 'cancelled' end, version = version + 1 where id = c.id;
  perform app.audit(c.tenant_id, 'command.cancelled', 'command', c.id::text, '{}');
end $$;

-- ---------------------------------------------------------------- worker
/* A plan is only ever a list of proposals. Anything this person couldn't do themselves is explained instead of offered. */
create function public.complete_command_job(p_job uuid, p_token uuid, p_reply text, p_steps jsonb, p_elsewhere text[], p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; c public.commands; v_can text[];
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'command.plan' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into c from public.commands where id = j.entity_id for update;
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) > 10 then raise exception 'INVALID_PLAN'; end if;
  v_can := array(select jsonb_array_elements_text(j.input -> 'can'));
  insert into public.command_steps (tenant_id, command_id, position, kind, title, details)
    select c.tenant_id, c.id, n, x ->> 'kind', left(x ->> 'title', 160), x -> 'details' from jsonb_array_elements(p_steps) with ordinality u(x, n) where x ->> 'kind' = any (v_can);
  update public.commands set status = 'ready', reply = left(coalesce(p_reply, ''), 2000), made_with = p_made_with,
    elsewhere = array(select distinct e from (select unnest(p_elsewhere) e union all select x ->> 'kind' from jsonb_array_elements(p_steps) x where not (x ->> 'kind' = any (v_can))) q) where id = c.id;
  -- No credit is used when no model wrote anything.
  if j.reservation_id is not null then perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end); end if;
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(c.tenant_id, 'command.planned', 'command', c.id::text, jsonb_build_object('steps', (select count(*) from public.command_steps where command_id = c.id)), 'ai_agent', j.created_by);
  return true;
end $$;
-- Changed from the company workspace version: requests have a result of their own to update.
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
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $$;

-- Changed from the company workspace version: requests, with the facts chosen for them.
create or replace function public.claim_ai_job(p_worker text, p_lease_seconds int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; r record; v_busy boolean;
begin
  -- A worker that died holds a lease that runs out. Its job is retried, then given up and refunded.
  for r in select * from public.ai_jobs where status = 'running' and locked_until < now() for update skip locked loop
    if r.attempts >= r.max_attempts then perform app.finish_job(r.id, 'failed', 'worker_lost');
    else update public.ai_jobs set status = 'queued', lock_token = null, locked_until = null where id = r.id; end if;
  end loop;
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - interval '12 hours' for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- A website check takes minutes. One per worker at a time, so posters and captions never wait behind them.
  v_busy := (select count(*) from public.ai_jobs where kind = 'site.check' and status = 'running') >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'));
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and (kind <> 'site.check' or not v_busy) order by run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' else 'module.poster_design' end);
    perform app.finish_job(j.id, 'failed', 'subscription_inactive');
  end loop;
  update public.ai_jobs set status = 'running', attempts = attempts + 1, locked_by = p_worker, lock_token = gen_random_uuid(),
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
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'command.plan' or j.reservation_id is not null));
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['knowledge_facts','commands','command_steps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('require_facts','open_fact','facts_for','sees_command','command_kinds','open_command','change_step','run_step'))
       or (n.nspname = 'public' and p.proname in ('save_fact','confirm_fact','delete_fact','request_command','save_command_step','skip_command_step','run_command','cancel_command','complete_command_job')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'complete_command_job' or f.proname = 'sees_command' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy knowledge_facts_read on public.knowledge_facts for select to authenticated using (case when brand_id is null then app.is_member(tenant_id) else app.can_access_brand(tenant_id, brand_id) end or app.has_support_access(tenant_id));
create policy commands_read on public.commands for select to authenticated using (app.sees_command(tenant_id, brand_id));
create policy command_steps_read on public.command_steps for select to authenticated using (exists (select 1 from public.commands c where c.id = command_id));

update public.features set release_status = 'beta', description = 'Ask for work in plain words, check the plan, and approve it before anything starts.' where key = 'module.command_center';

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('ask-the-command-center', 'guides', 'Ask for work in plain words', 'Get a plan from one sentence, and approve it before anything starts.', 2, 'You need the AI Command Center in your plan.

1. Open AI Command Center and choose a brand.
2. Write what you need, such as "Make a Diwali poster and a post for Friday".
3. Read the plan. Edit a step, or skip it.
4. Choose Approve. Nothing starts before that.

Posters and posts are made as drafts. They still go through your usual approval before anyone can download or post them.

## What it can plan

Posters, social posts, tasks, calendar entries and a check of your website. For anything else it tells you where to go.

## What it uses

One AI credit for a plan that AI writes. Posters and posts count as they always do. If AI is off, or you have no credits left, simple requests still work and use no credit.', true),
('save-facts-about-your-business', 'guides', 'Save facts about your business', 'Products, prices and answers that the Command Center can use.', 3, 'Open AI Command Center, then Facts. You need permission to edit brands.

1. Choose Add a fact.
2. Give it a short title, such as "Delivery charges", and write the answer.
3. Choose a brand, or leave it for the whole company.

When you ask for something, only the facts that match your words are used, and the plan shows which ones.

## Keep them right

A fact that nobody has checked for six months is marked. Choose Still right, or change it.

Don’t save passwords, bank details or customers’ personal details here. Everyone who can see the brand can read its facts.', true)
on conflict (slug) do nothing;
