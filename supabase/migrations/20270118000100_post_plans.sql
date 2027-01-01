-- Planning up to a month of social posts at once. A plan is a list of proposals: a person edits them and decides which become posts.

create table public.post_plans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  about text not null check (length(about) between 5 and 1000),
  from_day date not null,
  to_day date not null,
  channels text[] not null check (cardinality(channels) > 0),
  language text not null check (language ~ '^[a-z]{2,3}$'),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 4000), -- phone, website and hashtags, printed on every post as typed
  fact_ids uuid[] not null default '{}',
  status text not null default 'planning' check (status in ('planning','ready','done','failed','cancelled')),
  made_with text not null default '',
  version int not null default 1,
  failure text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_day >= from_day),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index post_plans_recent_idx on public.post_plans (tenant_id, created_at desc);
create trigger post_plans_touch before update on public.post_plans for each row execute function app.touch_updated_at();
create trigger post_plans_lock_tenant before update on public.post_plans for each row execute function app.lock_tenant_id();
create table public.post_plan_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  plan_id uuid not null,
  position int not null,
  at timestamptz not null,
  title text not null default '' check (length(title) <= 160),
  message text not null default '' check (length(message) <= 1000), -- empty: nobody has said what this one is about
  objective text not null default 'awareness' check (objective in ('offer','festival','product','event','awareness','hiring','announcement')),
  offer text not null default '' check (length(offer) <= 80),
  status text not null default 'proposed' check (status in ('proposed','skipped','done')),
  post_id uuid, -- the post it became; kept when that post is deleted
  error text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  check ((status = 'done') = (post_id is not null)),
  unique (plan_id, position),
  foreign key (tenant_id, plan_id) references public.post_plans (tenant_id, id) on delete cascade
);
create trigger post_plan_items_lock_tenant before update on public.post_plan_items for each row execute function app.lock_tenant_id();
alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','post.plan','site.check','command.plan','whatsapp.reply','ads.write','video.write','video.render','call.turn','help.answer','document.read'));

-- ---------------------------------------------------------------- customer functions
/* Days are India days. p_weekdays: 1 Monday to 7 Sunday. */
create function public.request_post_plan(p_tenant uuid, p_brand uuid, p_about text, p_from date, p_to date, p_weekdays int[], p_time time, p_channels text[], p_language text, p_details jsonb, p_idempotency_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_job uuid := gen_random_uuid(); v_about text := trim(coalesce(p_about, '')); r jsonb; v_slots timestamptz[]; v_facts uuid[];
begin
  perform app.require_brand(p_tenant, 'social.edit', p_brand);
  if (select release_status from public.features where key = 'module.social') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if length(v_about) not between 5 and 1000 then raise exception 'INVALID_POST_BRIEF'; end if;
  if coalesce(cardinality(p_channels), 0) = 0 then raise exception 'CHANNEL_REQUIRED'; end if;
  if (select count(distinct c) from unnest(p_channels) c join public.social_channels s on s.key = c) <> cardinality(p_channels) then raise exception 'INVALID_POST'; end if;
  if p_from is null or p_to is null or p_time is null or p_from < (now() at time zone 'Asia/Kolkata')::date or p_to < p_from or p_to > p_from + 30 or p_from > (now() at time zone 'Asia/Kolkata')::date + 300 then raise exception 'INVALID_PLAN_DAYS'; end if;
  select array_agg(t order by t) into v_slots from (select (d::date + p_time) at time zone 'Asia/Kolkata' t from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d where extract(isodow from d)::int = any (p_weekdays)) x where t > now();
  if v_slots is null then raise exception 'NO_PLAN_DAYS'; end if;
  if jsonb_typeof(p_details) is distinct from 'object' then raise exception 'INVALID_POST_BRIEF'; end if;
  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  select entity_id into v from public.ai_jobs where tenant_id = p_tenant and idempotency_key = p_idempotency_key and kind = 'post.plan';
  if found then return v; end if;
  if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
  -- Facts that share words with the request first, then what the company sells. Nothing else is sent.
  v_facts := app.facts_for(p_tenant, p_brand, v_about || ' ' || coalesce((select sells from public.brands where id = p_brand), ''));
  v_facts := v_facts || array(select id from public.knowledge_facts where tenant_id = p_tenant and (brand_id is null or brand_id = p_brand) and kind in ('product','service') and id <> all (v_facts) order by checked_at desc, title limit greatest(0, 12 - cardinality(v_facts)));
  insert into public.post_plans (tenant_id, brand_id, about, from_day, to_day, channels, language, details, fact_ids, created_by)
    values (p_tenant, p_brand, v_about, p_from, p_to, p_channels, p_language,
      jsonb_build_object('phone', left(trim(coalesce(p_details ->> 'phone', '')), 40), 'website', left(trim(coalesce(p_details ->> 'website', '')), 120), 'hashtags', left(trim(coalesce(p_details ->> 'hashtags', '')), 200)), v_facts, auth.uid()) returning id into v;
  insert into public.post_plan_items (tenant_id, plan_id, position, at) select p_tenant, v, n, t from unnest(v_slots) with ordinality u(t, n);
  -- Without a credit the plan is still made, from what the company has written about itself.
  r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
    values (v_job, p_tenant, p_brand, 'post.plan', v, jsonb_build_object('about', v_about, 'language', p_language,
      'days', (select jsonb_agg(to_char(t at time zone 'Asia/Kolkata', 'YYYY-MM-DD') order by t) from unnest(v_slots) t),
      -- Titles and days only. Notes are for the team, and meetings and deadlines are nobody else's business.
      'calendar', (select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'from', e.from_day, 'to', e.to_day) order by e.from_day), '[]') from (select * from public.calendar_entries
        where tenant_id = p_tenant and (brand_id is null or brand_id = p_brand) and kind in ('campaign','event') and from_day <= p_to + 7 and to_day >= p_from order by from_day limit 30) e),
      'recent', (select coalesce(jsonb_agg(x.title), '[]') from (select title from public.social_posts where tenant_id = p_tenant and brand_id = p_brand and status not in ('archived','cancelled','failed') order by created_at desc limit 30) x)),
      (r ->> 'reservation_id')::uuid, p_idempotency_key, auth.uid());
  perform app.audit(p_tenant, 'post_plan.requested', 'post_plan', v::text, jsonb_build_object('posts', cardinality(v_slots)));
  return v;
end $$;

create function app.open_post_plan(p_plan uuid) returns public.post_plans language plpgsql security definer set search_path = '' as $$
declare p public.post_plans;
begin
  select * into p from public.post_plans where id = p_plan for update;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(p.tenant_id, 'social.edit', p.brand_id);
  return p;
end $$;
/* Every change moves the version on, so what is approved is what the person saw. */
create function app.change_plan_item(p_item uuid, p_version int) returns public.post_plan_items language plpgsql security definer set search_path = '' as $$
declare i public.post_plan_items; p public.post_plans;
begin
  select * into i from public.post_plan_items where id = p_item;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  p := app.open_post_plan(i.plan_id);
  if p.status <> 'ready' then raise exception 'COMMAND_CLOSED'; end if;
  if p.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  select * into i from public.post_plan_items where id = p_item for update;
  if i.status = 'done' then raise exception 'COMMAND_CLOSED'; end if;
  update public.post_plans set version = version + 1 where id = p.id;
  return i;
end $$;
create function public.save_plan_post(p_item uuid, p_version int, p_title text, p_message text, p_objective text, p_offer text, p_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare i public.post_plan_items := app.change_plan_item(p_item, p_version);
begin
  if length(trim(coalesce(p_message, ''))) not between 5 and 1000 then raise exception 'INVALID_POST_BRIEF'; end if;
  if p_at is null or p_at < now() or p_at > now() + interval '1 year' then raise exception 'INVALID_POST_TIME'; end if;
  update public.post_plan_items set title = left(trim(coalesce(p_title, '')), 160), message = trim(p_message), objective = p_objective, offer = trim(coalesce(p_offer, '')), at = p_at, error = null where id = i.id;
end $$;
create function public.skip_plan_post(p_item uuid, p_version int, p_skip boolean) returns void language plpgsql security definer set search_path = '' as $$
declare i public.post_plan_items := app.change_plan_item(p_item, p_version);
begin
  update public.post_plan_items set status = case when coalesce(p_skip, true) then 'skipped' else 'proposed' end, error = null, decided_by = auth.uid(), decided_at = now() where id = i.id;
  update public.post_plans set status = 'done' where id = i.plan_id and not exists (select 1 from public.post_plan_items where plan_id = i.plan_id and status = 'proposed') and exists (select 1 from public.post_plan_items where plan_id = i.plan_id and status = 'done');
end $$;

/* One approved day becomes a draft post with its date. It still needs the usual approval before anyone can use it. */
create function app.make_planned_post(pl public.post_plans, i public.post_plan_items, p_wait int) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.social_posts; v_job uuid := gen_random_uuid(); v_key text := 'plan-item:' || i.id; v_brief jsonb; r jsonb;
begin
  v_brief := jsonb_build_object('message', i.message, 'objective', i.objective, 'language', pl.language, 'audience', '', 'offer', i.offer, 'when', '', 'where', '') || pl.details;
  insert into public.social_posts (tenant_id, brand_id, title, brief, channels, status, created_by)
    values (pl.tenant_id, pl.brand_id, coalesce(nullif(i.title, ''), left(i.message, 80)), v_brief || jsonb_build_object('key', v_key), pl.channels, 'generating', auth.uid()) returning * into p;
  -- One credit for each. When they run out, the captions start from the words in the plan.
  r := public.reserve_usage(pl.tenant_id, 'ai_credits', 1, 'job:' || v_job, 86400);
  -- A few seconds apart, so one company's month doesn't hold up everyone else's work.
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by, run_after)
    values (v_job, pl.tenant_id, pl.brand_id, 'post.write', p.id, jsonb_build_object('brief', v_brief, 'channels', pl.channels, 'design', null, 'asset', null), (r ->> 'reservation_id')::uuid, v_key, auth.uid(), now() + make_interval(secs => p_wait));
  perform app.set_post_time(p, i.at);
  perform app.audit(pl.tenant_id, 'post.writing_requested', 'post', p.id::text, jsonb_build_object('name', p.title, 'plan', pl.id));
  return p.id;
end $$;
/* Makes the posts that have words. One that can't be made says why and stays; the others go ahead. */
create function public.approve_post_plan(p_plan uuid, p_version int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare pl public.post_plans := app.open_post_plan(p_plan); i public.post_plan_items; v uuid; n int := 0; bad int := 0;
begin
  if pl.status <> 'ready' then raise exception 'COMMAND_CLOSED'; end if;
  if pl.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  if not exists (select 1 from public.brands where id = pl.brand_id and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  for i in select * from public.post_plan_items where plan_id = pl.id and status = 'proposed' and length(message) >= 5 order by at for update loop
    begin
      v := app.make_planned_post(pl, i, n * 3);
      update public.post_plan_items set status = 'done', post_id = v, error = null, decided_by = auth.uid(), decided_at = now() where id = i.id;
      n := n + 1;
    exception when raise_exception or insufficient_privilege then
      if sqlerrm !~ '^[A-Z_]+(:[a-z_.:]*)?$' then raise; end if; -- only our own coded errors are shown to people
      update public.post_plan_items set error = sqlerrm where id = i.id; bad := bad + 1;
    end;
  end loop;
  if n = 0 and bad = 0 then raise exception 'INVALID_POST_BRIEF'; end if;
  update public.post_plans set version = version + 1, status = case when exists (select 1 from public.post_plan_items where plan_id = pl.id and status = 'proposed') then status else 'done' end where id = pl.id;
  if n > 0 then perform app.audit(pl.tenant_id, 'post_plan.approved', 'post_plan', pl.id::text, jsonb_build_object('posts', n)); end if;
  return jsonb_build_object('started', n, 'problems', bad);
end $$;
create function public.cancel_post_plan(p_plan uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.post_plans; v uuid;
begin
  -- Job before plan, the same order the worker uses.
  select id into v from public.ai_jobs where entity_id = p_plan and kind = 'post.plan' and status in ('queued','running') for update;
  p := app.open_post_plan(p_plan);
  if p.status not in ('planning','ready') then raise exception 'NOT_CANCELLABLE'; end if;
  if v is not null then perform app.finish_job(v, 'cancelled', 'cancelled'); end if;
  update public.post_plan_items set status = 'skipped', decided_by = auth.uid(), decided_at = now() where plan_id = p.id and status = 'proposed';
  update public.post_plans set version = version + 1, status = case when exists (select 1 from public.post_plan_items where plan_id = p.id and status = 'done') then 'done' else 'cancelled' end where id = p.id;
  perform app.audit(p.tenant_id, 'post_plan.cancelled', 'post_plan', p.id::text, '{}');
end $$;

-- ---------------------------------------------------------------- worker
/* p_posts has one entry for each day, in order. An empty message leaves that day for a person to fill in. */
create function public.complete_post_plan_job(p_job uuid, p_token uuid, p_posts jsonb, p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; p public.post_plans;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'post.plan' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into p from public.post_plans where id = j.entity_id for update;
  if jsonb_typeof(p_posts) is distinct from 'array' or jsonb_array_length(p_posts) <> (select count(*) from public.post_plan_items where plan_id = p.id) then raise exception 'INVALID_PLAN'; end if;
  update public.post_plan_items i set title = left(x ->> 'title', 160), message = left(x ->> 'message', 1000), objective = x ->> 'objective', offer = left(x ->> 'offer', 80)
    from jsonb_array_elements(p_posts) with ordinality u(x, n) where i.plan_id = p.id and i.position = u.n;
  update public.post_plans set status = 'ready', made_with = p_made_with where id = p.id;
  -- No credit is used when no model wrote anything.
  if j.reservation_id is not null then perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end); end if;
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(p.tenant_id, 'post_plan.written', 'post_plan', p.id::text, '{}', 'ai_agent', j.created_by);
  return true;
end $$;

-- Changed from the WhatsApp version: a month plan has a result of its own to update.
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
    elsif j.kind = 'post.plan' then
      update public.post_plans set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error where id = j.entity_id and status = 'planning';
    elsif j.kind = 'whatsapp.reply' then
      if p_status = 'failed' and exists (select 1 from public.whatsapp_chats c where c.id = j.entity_id and c.waiting and app.chat_mode(c) = 'ai') then perform app.hand_over(j.entity_id, 'failed'); end if;
    elsif j.kind = 'call.turn' then
      if p_status = 'failed' and exists (select 1 from public.voice_calls c where c.id = j.entity_id and c.status = 'live' and c.waiting) then perform app.call_turn_by_rules(j.entity_id); end if;
    elsif j.kind = 'help.answer' then
      perform app.help_without_ai(j.entity_id);
    elsif j.kind = 'document.read' then
      update public.knowledge_documents set status = 'failed', failure = left(coalesce(p_error, ''), 200) where asset_id = j.entity_id and status = 'reading';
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
end $function$;

-- Changed from the documents version: month plans, and posts written without a credit.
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
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - case when kind in ('call.turn','help.answer') then interval '1 minute' when kind = 'whatsapp.reply' then interval '10 minutes' else interval '12 hours' end for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- Website checks take minutes and videos take most of a machine. One of each per worker at a time, so posters and captions never wait behind them.
  select coalesce(array_agg(x.kind), '{}') into v_busy from (select kind from public.ai_jobs where kind in ('site.check','video.render') and status = 'running' group by kind
    having count(*) >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'))) x;
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and kind <> all (v_busy) order by (kind = 'call.turn') desc, (kind = 'help.answer') desc, (kind = 'whatsapp.reply') desc, run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when j.kind = 'help.answer'; -- help is for everyone, also while a workspace is unpaid
    exit when j.kind = 'document.read' and (app.feature_access(j.tenant_id, 'module.command_center') or app.feature_access(j.tenant_id, 'module.whatsapp') or app.feature_access(j.tenant_id, 'module.voice'));
    exit when j.kind <> 'document.read' and app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'post.plan' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'call.turn' then 'module.voice' when 'ads.write' then 'module.' || (j.input ->> 'platform') when 'video.write' then 'module.video_studio' when 'video.render' then 'module.video_studio' else 'module.poster_design' end);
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
    'known', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'body', f.body)), '[]') from public.post_plans pp join public.knowledge_facts f on f.id = any (pp.fact_ids) where j.kind = 'post.plan' and pp.id = j.entity_id),
    -- The last messages, without the customer's name or number, and the facts that share words with what they last asked.
    'chat', case when j.kind = 'whatsapp.reply' then jsonb_build_object(
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('from', case author when 'customer' then 'customer' when 'person' then 'team' else 'assistant' end, 'text', left(body, 1000)) order by id), '[]')
        from (select * from public.whatsapp_messages where chat_id = j.entity_id and author <> 'note' and kind = 'text' order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.chat_facts(j.entity_id)))) end,
    -- What was said, and the question the caller may be answering. Never who they are.
    'call', (select jsonb_build_object('question', c.questions[c.step], 'language', c.language,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('from', m.who, 'text', m.body) order by m.id), '[]') from (select * from public.voice_lines where call_id = c.id order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.call_facts(c)))) from public.voice_calls c where j.kind = 'call.turn' and c.id = j.entity_id),
    -- Only the question, the one before it, and published articles. Nothing about the company or the person.
    'help', (select jsonb_build_object('question', h.question,
      'before', (select jsonb_build_object('question', b.question, 'answer', b.answer) from public.help_questions b where b.id = h.follows),
      'articles', (select coalesce(jsonb_agg(jsonb_build_object('slug', a.slug, 'title', a.title, 'body', a.body) order by x.n), '[]') from jsonb_array_elements_text(j.input -> 'articles') with ordinality x(slug, n) join public.help_articles a on a.slug = x.slug and a.is_published))
      from public.help_questions h where j.kind = 'help.answer' and h.id = j.entity_id),
    'document', (select jsonb_build_object('path', a.storage_path, 'mime', a.mime, 'name', a.name) from public.brand_assets a where j.kind = 'document.read' and a.id = j.entity_id and a.status = 'ready'),
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'document.read' and (j.kind not in ('command.plan','post.plan','post.write') or j.reservation_id is not null)));
end $function$;

-- Changed from the social posts version: a post from a plan may have no credit held for it.
CREATE OR REPLACE FUNCTION public.complete_post_job(p_job uuid, p_token uuid, p_captions jsonb, p_made_with text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.ai_jobs; p public.social_posts;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'post.write' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into p from public.social_posts where id = j.entity_id for update;
  perform app.add_post_version(p, p_captions, (j.input ->> 'design')::uuid, (j.input ->> 'asset')::uuid, p_made_with);
  -- No credit is used when no model wrote anything.
  if j.reservation_id is not null then perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end); end if;
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'post.written', 'post', p.id::text, jsonb_build_object('name', p.title, 'job', j.id), 'ai_agent', j.created_by);
  return true;
end $function$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['post_plans','post_plan_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('open_post_plan','change_plan_item','make_planned_post'))
       or (n.nspname = 'public' and p.proname in ('request_post_plan','save_plan_post','skip_plan_post','approve_post_plan','cancel_post_plan','complete_post_plan_job')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'complete_post_plan_job' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy post_plans_read on public.post_plans for select to authenticated using (app.can(tenant_id, 'social.view', brand_id) or app.has_support_access(tenant_id));
create policy post_plan_items_read on public.post_plan_items for select to authenticated using (exists (select 1 from public.post_plans p where p.id = plan_id));

-- Only where nobody has edited it.
update public.help_articles set version = version + 1, body = body || $a$

## Plan a month at once

On the Social media page, choose Plan a month. Say what you want to talk about, pick the days and the time, and press Make the plan. You get one idea for each day.

Change, move or skip any of them. Nothing is written until you press Make the posts. Each one then becomes a draft on your calendar, and needs approval like any other post.

AI uses one credit for the plan and one for each post it writes. Without AI, the ideas come from what you’ve written about your brand, and some days may be left for you to fill in.$a$ where slug = 'plan-social-posts' and version = 1;
