-- Advertising plans for Meta and Google.
-- A plan is written here, approved by someone who may spend money, then set up by a person in Meta or Google.
-- Nothing in this file connects to an advertising account. Results are typed in by hand and labelled that way.

create table public.ad_plans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  brand_id uuid not null,
  platform text not null check (platform in ('meta_ads','google_ads')),
  name text not null check (length(trim(name)) between 1 and 120),
  goal text not null check (goal in ('awareness','traffic','engagement','leads','sales')),
  url text not null default '' check (length(url) <= 500 and (url = '' or url ~* '^https?://[^\s]+$')),
  daily_budget_minor bigint not null check (daily_budget_minor between 100 and 1000000000),
  target_cost_minor bigint check (target_cost_minor between 100 and 1000000000),
  from_day date not null,
  to_day date not null,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 4000),
  brief jsonb not null default '{}' check (jsonb_typeof(brief) = 'object' and octet_length(brief::text) <= 8000),
  content jsonb not null,
  design_id uuid references public.designs(id) on delete set null,
  status text not null default 'draft' check (status in ('writing','draft','in_review','changes_requested','approved','live','ended','archived')),
  revision uuid not null default gen_random_uuid(), -- changes with every edit; an approval names the one it is for
  made_with text not null default '',
  failure text,
  idempotency_key text not null check (length(idempotency_key) between 8 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  live_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_day between from_day and from_day + 365),
  check (platform = 'meta_ads' or goal in ('traffic','leads','sales')),
  unique (tenant_id, id),
  unique (tenant_id, idempotency_key),
  foreign key (tenant_id, brand_id) references public.brands(tenant_id, id) on delete cascade
);
create index ad_plans_list on public.ad_plans (tenant_id, platform, updated_at desc);
create index ad_plans_brand on public.ad_plans (tenant_id, brand_id);
create index ad_plans_design on public.ad_plans (design_id) where design_id is not null;
create index ad_plans_created_by on public.ad_plans (created_by) where created_by is not null;
create trigger ad_plans_touch before update on public.ad_plans for each row execute function app.touch_updated_at();
create trigger ad_plans_lock_tenant before update on public.ad_plans for each row execute function app.lock_tenant_id();
alter table public.ad_plans enable row level security;
revoke all on public.ad_plans from anon, authenticated;
grant select on public.ad_plans to authenticated;
create policy ad_plans_read on public.ad_plans for select to authenticated
  using (app.can(tenant_id, platform || '.view', brand_id) or app.has_support_access(tenant_id));

-- Results live with the spend they belong to, so a report never counts the same rupee twice.
alter table public.ad_spend
  add column plan_id uuid,
  add column impressions bigint check (impressions between 0 and 100000000000),
  add column clicks bigint check (clicks between 0 and 100000000000),
  add column results bigint check (results between 0 and 1000000000),
  add constraint ad_spend_plan_fkey foreign key (tenant_id, plan_id) references public.ad_plans(tenant_id, id) on delete set null (plan_id),
  add constraint ad_spend_clicks_shown check (clicks <= impressions);
create index ad_spend_plan on public.ad_spend (plan_id, from_day) where plan_id is not null;
drop policy ad_spend_read on public.ad_spend;
create policy ad_spend_read on public.ad_spend for select to authenticated using (
  app.can(tenant_id, 'analytics.view', brand_id) or app.can(tenant_id, 'analytics.spend', brand_id)
  or (plan_id is not null and app.can(tenant_id, source || '.view', brand_id)) or app.has_support_access(tenant_id));

-- Wherever a linked entry is changed from, it keeps its plan's brand, place and name, and two entries never cover the same day.
create function app.keep_ad_result() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans;
begin
  if new.plan_id is null then return new; end if;
  select * into p from public.ad_plans where id = new.plan_id for update; -- two entries saved at once wait for each other here
  new.brand_id := p.brand_id; new.source := p.platform; new.campaign := p.name;
  if exists (select 1 from public.ad_spend s where s.plan_id = new.plan_id and s.id <> new.id and s.from_day <= new.to_day and s.to_day >= new.from_day) then raise exception 'AD_DAYS_OVERLAP'; end if;
  return new;
end $$;
create trigger ad_spend_keep_result before insert or update on public.ad_spend for each row execute function app.keep_ad_result();

alter table public.approvals drop constraint approvals_entity_type_check;
alter table public.approvals add constraint approvals_entity_type_check check (entity_type in ('design','post','meta_ad','google_ad'));
drop policy approvals_read on public.approvals;
create policy approvals_read on public.approvals for select to authenticated using (
  app.can(tenant_id, case entity_type when 'post' then 'social.view' when 'meta_ad' then 'meta_ads.view' when 'google_ad' then 'google_ads.view' else 'creative.view' end, brand_id) or app.has_support_access(tenant_id));
alter table public.ai_jobs drop constraint ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply','ads.write'));

-- ---------- the words ----------
/* Shape and size always. With p_ready, everything the platform needs as well. */
create function app.check_ad_content(p_platform text, c jsonb, p_ready boolean) returns void language plpgsql immutable set search_path = '' as $$
declare k text; g boolean := p_platform = 'google_ads'; v text; v_bare text;
begin
  if jsonb_typeof(c) is distinct from 'object' or octet_length(c::text) > 60000 or exists (select 1 from jsonb_object_keys(c) x where x not in ('headlines','texts','keywords','negatives')) then raise exception 'INVALID_AD'; end if;
  foreach k in array array['headlines','texts','keywords','negatives'] loop
    if jsonb_typeof(c -> k) is distinct from 'array' then raise exception 'INVALID_AD'; end if;
    if exists (select 1 from jsonb_array_elements(c -> k) e where jsonb_typeof(e) <> 'string' or length(trim(e #>> '{}')) = 0 or length(e #>> '{}') > (case k when 'texts' then 2000 else 255 end)) then raise exception 'INVALID_AD'; end if;
    if (select count(distinct lower(trim(e))) from jsonb_array_elements_text(c -> k) e) <> jsonb_array_length(c -> k) then raise exception 'AD_REPEATS'; end if;
  end loop;
  if jsonb_array_length(c -> 'headlines') > (case when g then 15 else 5 end) or jsonb_array_length(c -> 'texts') > (case when g then 4 else 5 end)
     or jsonb_array_length(c -> 'keywords') > (case when g then 200 else 0 end) or jsonb_array_length(c -> 'negatives') > (case when g then 200 else 0 end) then raise exception 'AD_TOO_MANY'; end if;
  for v in select jsonb_array_elements_text((c -> 'keywords') || (c -> 'negatives')) loop
    v_bare := trim(regexp_replace(v, '^(\[(.*)\]|"(.*)")$', '\2\3'));
    if length(v_bare) not between 1 and 80 or cardinality(regexp_split_to_array(v_bare, '\s+')) > 10 or v_bare ~ '[\[\]"!@%*,;<>{}|\\^=~`()]' then raise exception 'INVALID_KEYWORD:%', left(v, 60); end if;
  end loop;
  if not p_ready then return; end if;
  if g then
    if exists (select 1 from jsonb_array_elements_text(c -> 'headlines') e where char_length(e) > 30) or exists (select 1 from jsonb_array_elements_text(c -> 'texts') e where char_length(e) > 90) then raise exception 'AD_TOO_LONG'; end if;
    if jsonb_array_length(c -> 'headlines') < 3 or jsonb_array_length(c -> 'texts') < 2 or jsonb_array_length(c -> 'keywords') < 1 then raise exception 'AD_NOT_READY:google'; end if;
  elsif jsonb_array_length(c -> 'headlines') < 1 or jsonb_array_length(c -> 'texts') < 1 then raise exception 'AD_NOT_READY:meta'; end if;
end $$;

create function app.edit_ad_plan(p_plan uuid) returns public.ad_plans language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans;
begin
  select * into p from public.ad_plans where id = p_plan for update;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, p.platform || '.manage', p.brand_id);
  return p;
end $$;
create function app.withdraw_ad_approval(p_plan uuid) returns void language sql security definer set search_path = '' as $$
  update public.approvals set status = 'withdrawn', decided_by = auth.uid(), decided_at = now()
  where entity_type in ('meta_ad','google_ad') and entity_id = p_plan and status = 'pending'
$$;

/* Makes a plan, or changes one. Any change takes the plan back to draft, so an approval only ever covers what was approved. */
create function public.save_ad_plan(p_tenant uuid, p_plan uuid, p_expected uuid, p_brand uuid, p_platform text, p_name text, p_goal text, p_url text, p_daily_budget_minor bigint, p_target_cost_minor bigint,
  p_from date, p_to date, p_details jsonb, p_brief jsonb, p_content jsonb, p_design uuid, p_write boolean, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans; v_job uuid := gen_random_uuid(); v_existing uuid; r jsonb; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_platform is null or p_platform not in ('meta_ads','google_ads') then raise exception 'INVALID_AD'; end if;
  perform app.require_brand(p_tenant, p_platform || '.manage', p_brand);
  if (select release_status from public.features where key = 'module.' || p_platform) = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 365 or p_to < v_today or p_from < v_today - 365 then raise exception 'INVALID_AD_DATES'; end if;
  if p_daily_budget_minor is null or p_daily_budget_minor not between 100 and 1000000000 or p_target_cost_minor not between 100 and 1000000000 then raise exception 'INVALID_AD_BUDGET'; end if;
  if length(trim(coalesce(p_url, ''))) > 500 or coalesce(trim(p_url), '') !~* '^(https?://[^\s]+)?$' then raise exception 'INVALID_AD_LINK'; end if;
  if coalesce(length(trim(p_name)), 0) not between 1 and 120 or p_goal is null or p_goal not in ('awareness','traffic','engagement','leads','sales') or (p_platform = 'google_ads' and p_goal in ('awareness','engagement'))
     or jsonb_typeof(p_details) is distinct from 'object' or octet_length(p_details::text) > 4000 or jsonb_typeof(p_brief) is distinct from 'object' or octet_length(p_brief::text) > 8000 then raise exception 'INVALID_AD'; end if;
  if p_write and coalesce(length(trim(p_brief ->> 'about')), 0) not between 5 and 1000 then raise exception 'INVALID_AD_BRIEF'; end if;
  perform app.check_ad_content(p_platform, p_content, false);
  if p_design is not null and not exists (select 1 from public.designs where id = p_design and tenant_id = p_tenant and brand_id = p_brand and approved_version_id is not null) then raise exception 'POSTER_NOT_APPROVED'; end if;

  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  if p_plan is null then
    select id into v_existing from public.ad_plans where tenant_id = p_tenant and idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
    if (select count(*) from public.ad_plans where tenant_id = p_tenant) >= 2000 then raise exception 'TOO_MANY_ADS'; end if;
    insert into public.ad_plans (tenant_id, brand_id, platform, name, goal, url, daily_budget_minor, target_cost_minor, from_day, to_day, details, brief, content, design_id, idempotency_key, created_by)
      values (p_tenant, p_brand, p_platform, trim(p_name), p_goal, coalesce(trim(p_url), ''), p_daily_budget_minor, p_target_cost_minor, p_from, p_to, p_details, p_brief, p_content, p_design, p_idempotency_key, auth.uid()) returning * into p;
  else
    p := app.edit_ad_plan(p_plan);
    if p.tenant_id <> p_tenant or p.brand_id <> p_brand or p.platform <> p_platform then raise exception 'NOT_FOUND'; end if;
    if p.status not in ('draft','in_review','changes_requested','approved') then raise exception 'AD_CLOSED'; end if;
    if p.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
    perform app.withdraw_ad_approval(p.id);
    update public.ad_plans set name = trim(p_name), goal = p_goal, url = coalesce(trim(p_url), ''), daily_budget_minor = p_daily_budget_minor, target_cost_minor = p_target_cost_minor, from_day = p_from, to_day = p_to,
      details = p_details, brief = p_brief, content = p_content, design_id = p_design, status = 'draft', revision = gen_random_uuid(), failure = null, made_with = case when content = p_content then made_with else '' end where id = p.id;
  end if;

  if p_write then
    if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
    r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:ai_credits'; end if;
      raise exception 'FEATURE_LOCKED:ai_credits:%', r ->> 'reason' using errcode = '42501';
    end if;
    insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
      values (v_job, p_tenant, p_brand, 'ads.write', p.id, jsonb_build_object('platform', p_platform, 'goal', p_goal, 'brief', p_brief), (r ->> 'reservation_id')::uuid, v_job::text, auth.uid());
    update public.ad_plans set status = 'writing' where id = p.id;
  end if;
  perform app.audit(p_tenant, case when p_plan is null then 'ad_plan.created' else 'ad_plan.changed' end, 'ad_plan', p.id::text,
    jsonb_build_object('name', trim(p_name), 'platform', p_platform, 'daily_budget_minor', p_daily_budget_minor, 'from', p_from, 'to', p_to)
    || case when p_plan is null then '{}' else jsonb_build_object('previous_daily_budget_minor', p.daily_budget_minor, 'previous_from', p.from_day, 'previous_to', p.to_day) end);
  return p.id;
end $$;

create function public.complete_ads_job(p_job uuid, p_token uuid, p_content jsonb, p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; p public.ad_plans;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'ads.write' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into p from public.ad_plans where id = j.entity_id for update;
  -- With no model, the plan keeps the words it already has.
  if p_made_with <> 'rules' then perform app.check_ad_content(p.platform, p_content, false); end if;
  update public.ad_plans set content = case when p_made_with = 'rules' then content else p_content end, made_with = p_made_with, status = 'draft', failure = null, revision = gen_random_uuid() where id = p.id;
  perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end);
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'ad_plan.written', 'ad_plan', p.id::text, jsonb_build_object('name', p.name, 'job', j.id), 'ai_agent', j.created_by);
  return true;
end $$;
create function public.cancel_ad_writing(p_plan uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_job uuid; p public.ad_plans;
begin
  select id into v_job from public.ai_jobs where entity_id = p_plan and status in ('queued','running') for update; -- job first, as the worker does
  p := app.edit_ad_plan(p_plan);
  if v_job is null then raise exception 'NOT_CANCELLABLE'; end if;
  perform app.finish_job(v_job, 'cancelled', 'cancelled');
  perform app.audit(p.tenant_id, 'ad_plan.writing_cancelled', 'ad_plan', p.id::text, jsonb_build_object('name', p.name));
end $$;

create function public.submit_ad_plan(p_plan uuid, p_revision uuid, p_note text) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans := app.edit_ad_plan(p_plan); v_id uuid;
begin
  if p.status not in ('draft','changes_requested') then raise exception 'AD_CLOSED'; end if;
  if p.revision is distinct from p_revision then raise exception 'EDIT_CONFLICT'; end if;
  if p.to_day < (now() at time zone 'Asia/Kolkata')::date then raise exception 'AD_DATES_PASSED'; end if;
  if p.url = '' then raise exception 'AD_LINK_REQUIRED'; end if;
  perform app.check_ad_content(p.platform, p.content, true);
  insert into public.approvals (tenant_id, brand_id, entity_type, entity_id, version_id, title, note, requested_by)
    values (p.tenant_id, p.brand_id, case p.platform when 'meta_ads' then 'meta_ad' else 'google_ad' end, p.id, p.revision, p.name, coalesce(trim(p_note), ''), auth.uid()) returning id into v_id;
  update public.ad_plans set status = 'in_review' where id = p.id;
  perform app.audit(p.tenant_id, 'ad_plan.submitted', 'ad_plan', p.id::text, jsonb_build_object('name', p.name, 'daily_budget_minor', p.daily_budget_minor));
  return v_id;
end $$;

/* Records what a person did in Meta or Google. It starts and stops nothing there. */
create function public.record_ad_running(p_plan uuid, p_running boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans := app.edit_ad_plan(p_plan);
begin
  if p_running is null then raise exception 'INVALID_AD'; end if;
  if p.status <> (case when p_running then 'approved' else 'live' end) then raise exception '%', case when p_running and p.status not in ('live','ended','archived') then 'AD_NOT_APPROVED' else 'AD_CLOSED' end; end if;
  if p_running and p.to_day < (now() at time zone 'Asia/Kolkata')::date then raise exception 'AD_DATES_PASSED'; end if;
  update public.ad_plans set status = case when p_running then 'live' else 'ended' end, live_at = case when p_running then now() else live_at end, ended_at = case when p_running then null else now() end where id = p.id;
  perform app.audit(p.tenant_id, case when p_running then 'ad_plan.started' else 'ad_plan.stopped' end, 'ad_plan', p.id::text, jsonb_build_object('name', p.name));
end $$;
create function public.archive_ad_plan(p_plan uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans := app.edit_ad_plan(p_plan);
begin
  if p.status in ('writing','live','archived') then raise exception 'AD_CLOSED'; end if;
  perform app.withdraw_ad_approval(p.id);
  update public.ad_plans set status = 'archived' where id = p.id;
  perform app.audit(p.tenant_id, 'ad_plan.archived', 'ad_plan', p.id::text, jsonb_build_object('name', p.name));
end $$;

-- ---------- results, typed in by hand ----------
create function public.save_ad_results(p_plan uuid, p_entry uuid, p_from date, p_to date, p_amount_minor bigint, p_impressions bigint, p_clicks bigint, p_results bigint) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans := app.edit_ad_plan(p_plan); v public.ad_spend; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p.status not in ('live','ended') then raise exception 'AD_NOT_RUNNING'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 365 or p_to > v_today or p_from < v_today - 1095 then raise exception 'INVALID_SPEND_DATES'; end if;
  if p_amount_minor is null or p_amount_minor not between 1 and 100000000000 then raise exception 'INVALID_SPEND_AMOUNT'; end if;
  if p_impressions is null or p_clicks is null or p_results is null or p_clicks < 0 or p_results < 0 or p_results > 1000000000 or p_impressions < p_clicks or p_impressions > 100000000000 then raise exception 'INVALID_AD_RESULTS'; end if;
  if p_entry is null then
    if (select count(*) from public.ad_spend where tenant_id = p.tenant_id) >= 5000 then raise exception 'TOO_MANY_SPENDS'; end if;
    insert into public.ad_spend (tenant_id, brand_id, source, campaign, from_day, to_day, amount_minor, impressions, clicks, results, plan_id, created_by)
      values (p.tenant_id, p.brand_id, p.platform, p.name, p_from, p_to, p_amount_minor, p_impressions, p_clicks, p_results, p.id, auth.uid()) returning * into v;
  else
    select * into v from public.ad_spend where id = p_entry and plan_id = p.id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update public.ad_spend set from_day = p_from, to_day = p_to, amount_minor = p_amount_minor, impressions = p_impressions, clicks = p_clicks, results = p_results where id = v.id;
  end if;
  perform app.audit(p.tenant_id, case when p_entry is null then 'ad_results.added' else 'ad_results.changed' end, 'ad_plan', p.id::text,
    jsonb_build_object('name', p.name, 'from', p_from, 'to', p_to, 'amount_minor', p_amount_minor) || case when p_entry is null then '{}' else jsonb_build_object('previous_amount_minor', v.amount_minor) end);
  return v.id;
end $$;
create function public.delete_ad_results(p_plan uuid, p_entry uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans := app.edit_ad_plan(p_plan); v public.ad_spend;
begin
  delete from public.ad_spend where id = p_entry and plan_id = p.id returning * into v;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(p.tenant_id, 'ad_results.deleted', 'ad_plan', p.id::text, jsonb_build_object('name', p.name, 'from', v.from_day, 'to', v.to_day, 'amount_minor', v.amount_minor));
end $$;

/* What the numbers support saying, and nothing they don't.
   Cost is judged against the customer's own target, as a count that varies by chance: results have to be further from what the target predicts than luck would
   explain about 19 times in 20. Results often arrive days after the click, so the last three days are left out. */
create function public.ad_advice(p_plan uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.ad_plans; t record; s record; n record; o record; v jsonb := '[]'; v_today date := (now() at time zone 'Asia/Kolkata')::date; v_expected numeric; v_pool numeric; v_se numeric;
begin
  select * into p from public.ad_plans where id = p_plan;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, p.platform || '.view', p.brand_id);
  select coalesce(sum(amount_minor), 0) spend, coalesce(sum(impressions), 0) shown, coalesce(sum(clicks), 0) clicks, coalesce(sum(results), 0) results, coalesce(sum(to_day - from_day + 1), 0) days, max(to_day) last_day, min(from_day) first_day
    into t from public.ad_spend where plan_id = p.id;
  if p.status = 'live' and p.to_day < v_today then v := v || jsonb_build_object('code', 'past_end', 'level', 'danger', 'day', p.to_day); end if;
  if p.status = 'live' and coalesce(t.last_day, (p.live_at at time zone 'Asia/Kolkata')::date) < v_today - 7 then v := v || jsonb_build_object('code', 'stale', 'level', 'warn', 'day', t.last_day); end if;
  if t.days > 0 then
    if t.spend > p.daily_budget_minor * (p.to_day - p.from_day + 1) then v := v || jsonb_build_object('code', 'over_total', 'level', 'danger', 'spend', t.spend, 'planned', p.daily_budget_minor * (p.to_day - p.from_day + 1)); end if;
    if t.days < 7 then v := v || jsonb_build_object('code', 'early', 'level', 'info', 'days', t.days);
    else
      -- A single day may run over and another under, so pace is judged over a week or more.
      if t.spend > p.daily_budget_minor * t.days * 1.15 then v := v || jsonb_build_object('code', 'fast', 'level', 'warn', 'per_day', round(t.spend::numeric / t.days), 'planned', p.daily_budget_minor);
      elsif t.spend < p.daily_budget_minor * t.days * 0.5 then v := v || jsonb_build_object('code', 'slow', 'level', 'info', 'per_day', round(t.spend::numeric / t.days), 'planned', p.daily_budget_minor); end if;
      select coalesce(sum(amount_minor), 0) spend, coalesce(sum(results), 0) results, coalesce(sum(clicks), 0) clicks into s from public.ad_spend where plan_id = p.id and to_day <= v_today - 3;
      if p.target_cost_minor is not null then
        v_expected := s.spend::numeric / p.target_cost_minor;
        if v_expected >= 3 and s.results < v_expected - 1.96 * sqrt(v_expected) or (v_expected >= 3 and s.results = 0) then
          v := v || jsonb_build_object('code', case when s.results = 0 then 'nothing' else 'dear' end, 'level', 'danger', 'spend', s.spend, 'results', s.results, 'target', p.target_cost_minor, 'cost', case when s.results > 0 then round(s.spend::numeric / s.results) end);
        elsif v_expected >= 3 and s.results > v_expected + 1.96 * sqrt(v_expected) then
          v := v || jsonb_build_object('code', 'cheap', 'level', 'good', 'spend', s.spend, 'results', s.results, 'target', p.target_cost_minor, 'cost', round(s.spend::numeric / s.results));
        end if;
      elsif s.results = 0 and s.clicks >= 100 then v := v || jsonb_build_object('code', 'clicks_only', 'level', 'warn', 'clicks', s.clicks, 'spend', s.spend); end if;
      -- A tired advertisement: the newest entry gets clearly fewer clicks for each showing than everything before it.
      select impressions shown, clicks, from_day into n from public.ad_spend where plan_id = p.id order by from_day desc limit 1;
      select coalesce(sum(impressions), 0) shown, coalesce(sum(clicks), 0) clicks into o from public.ad_spend where plan_id = p.id and from_day < n.from_day;
      if n.shown >= 1000 and o.shown >= 1000 and o.clicks > 0 then
        v_pool := (n.clicks + o.clicks)::numeric / (n.shown + o.shown); v_se := sqrt(v_pool * (1 - v_pool) * (1.0 / n.shown + 1.0 / o.shown));
        if v_se > 0 and n.clicks::numeric / n.shown < 0.7 * o.clicks / o.shown and (o.clicks::numeric / o.shown - n.clicks::numeric / n.shown) / v_se > 1.96 then
          v := v || jsonb_build_object('code', 'tired', 'level', 'warn', 'before', round(100.0 * o.clicks / o.shown, 2), 'now', round(100.0 * n.clicks / n.shown, 2)); end if;
      end if;
    end if;
  end if;
  return jsonb_build_object('totals', jsonb_build_object('spend', t.spend, 'impressions', t.shown, 'clicks', t.clicks, 'results', t.results, 'days', t.days, 'from', t.first_day, 'to', t.last_day), 'advice', v);
end $$;

revoke all on function app.keep_ad_result(), app.check_ad_content(text, jsonb, boolean), app.edit_ad_plan(uuid), app.withdraw_ad_approval(uuid) from public, anon, authenticated;
revoke all on function public.save_ad_plan(uuid, uuid, uuid, uuid, text, text, text, text, bigint, bigint, date, date, jsonb, jsonb, jsonb, uuid, boolean, text), public.complete_ads_job(uuid, uuid, jsonb, text), public.cancel_ad_writing(uuid), public.submit_ad_plan(uuid, uuid, text),
  public.record_ad_running(uuid, boolean), public.archive_ad_plan(uuid), public.save_ad_results(uuid, uuid, date, date, bigint, bigint, bigint, bigint), public.delete_ad_results(uuid, uuid), public.ad_advice(uuid) from public, anon, authenticated;
grant execute on function public.save_ad_plan(uuid, uuid, uuid, uuid, text, text, text, text, bigint, bigint, date, date, jsonb, jsonb, jsonb, uuid, boolean, text), public.cancel_ad_writing(uuid), public.submit_ad_plan(uuid, uuid, text),
  public.record_ad_running(uuid, boolean), public.archive_ad_plan(uuid), public.save_ad_results(uuid, uuid, date, date, bigint, bigint, bigint, bigint), public.delete_ad_results(uuid, uuid), public.ad_advice(uuid) to authenticated;
grant execute on function public.complete_ads_job(uuid, uuid, jsonb, text) to service_role;

update public.features set release_status = 'beta', name = 'Meta Ads Planning', description = 'Plan Facebook and Instagram ads, get the budget approved, and see what your results say. You run the ads in Meta yourself.' where key = 'module.meta_ads';
update public.features set release_status = 'beta', name = 'Google Ads Planning', description = 'Plan Google search ads and keywords, get the budget approved, and see what your results say. You run the ads in Google yourself.' where key = 'module.google_ads';
-- No account can be connected yet, so an allowance for connected accounts must not be sold.
update public.features set release_status = 'in_development' where key in ('meta_ad_accounts','google_ad_accounts');

-- ---------- shared functions that now know about advertising ----------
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
    elsif j.kind = 'ads.write' then
      -- The customer's own words are already in the plan, so there is always something to edit.
      update public.ad_plans set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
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
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'ads.write' then 'module.' || (j.input ->> 'platform') else 'module.poster_design' end);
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
end $function$
;

CREATE OR REPLACE FUNCTION public.decide_approval(p_approval uuid, p_approve boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.approvals;
begin
  select * into a from public.approvals where id = p_approval;
  if not found or not app.is_member(a.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(a.tenant_id, 'approvals.decide', a.brand_id);
  -- Agreeing to an advertisement is agreeing to spend money, so it takes both permissions.
  if a.entity_type in ('meta_ad','google_ad') then perform app.require_brand(a.tenant_id, 'ad_budgets.manage', a.brand_id); end if;
  -- The design or post first, then the approval: the same order as every edit.
  if a.entity_type = 'design' then perform 1 from public.designs where id = a.entity_id for update;
  elsif a.entity_type = 'post' then perform 1 from public.social_posts where id = a.entity_id for update;
  else perform 1 from public.ad_plans where id = a.entity_id for update; end if;
  select * into a from public.approvals where id = p_approval for update;
  if a.status <> 'pending' then raise exception 'ALREADY_DECIDED'; end if;
  if p_approve is null then raise exception 'INVALID_DECISION'; end if;
  if not p_approve and coalesce(length(trim(p_note)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;
  update public.approvals set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = coalesce(trim(p_note), '') where id = a.id;
  if a.entity_type = 'design' then
    update public.designs set status = case when p_approve then 'approved' else 'changes_requested' end,
      approved_version_id = case when p_approve then a.version_id else approved_version_id end where id = a.entity_id;
  elsif a.entity_type in ('meta_ad','google_ad') then
    if p_approve and (select to_day from public.ad_plans where id = a.entity_id) < (now() at time zone 'Asia/Kolkata')::date then raise exception 'AD_DATES_PASSED'; end if;
    update public.ad_plans set status = case when p_approve then 'approved' else 'changes_requested' end where id = a.entity_id;
  else
    update public.social_posts set status = case when p_approve then 'approved' else 'changes_requested' end where id = a.entity_id;
    if p_approve then
      insert into public.social_deliveries (tenant_id, post_id, channel)
        select a.tenant_id, a.entity_id, k from public.social_post_versions v, jsonb_object_keys(v.captions) k where v.id = a.version_id;
    end if;
  end if;
  perform app.audit(a.tenant_id, a.entity_type || case when p_approve then '.approved' else '.changes_requested' end, a.entity_type, a.entity_id::text,
    jsonb_build_object('name', a.title, 'version', a.version_id, 'note', p_note));
end $function$
;

CREATE OR REPLACE FUNCTION app.notify_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb := jsonb_build_object('title', new.title, 'type', new.entity_type, 'entity', new.entity_id);
begin
  if tg_op = 'INSERT' then
    perform app.notify(new.tenant_id, m.user_id, 'approval', 'approval_requested', 'approval:' || new.id, v, 'approval_requested', null) from public.tenant_memberships m
      where m.tenant_id = new.tenant_id and m.status = 'active' and m.user_id is distinct from new.requested_by
        and app.user_has_permission(m.user_id, new.tenant_id, 'approvals.decide')
        and (new.entity_type not in ('meta_ad','google_ad') or app.user_has_permission(m.user_id, new.tenant_id, 'ad_budgets.manage')) and app.user_in_brand(new.tenant_id, m.user_id, new.brand_id);
  elsif new.status in ('approved','rejected') and old.status = 'pending' and new.requested_by is distinct from new.decided_by and new.requested_by is not null then
    perform app.notify(new.tenant_id, new.requested_by, 'approval', 'approval_decided', 'approval-done:' || new.id, v || jsonb_build_object('approved', new.status = 'approved', 'note', new.decision_note), 'approval_decided', null);
  end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.search_workspace(p_tenant uuid, p_query text)
 RETURNS TABLE(kind text, id uuid, title text, detail text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare v text := lower(trim(regexp_replace(left(coalesce(p_query, ''), 80), '\s+', ' ', 'g'))); w text[]; v_digits text := regexp_replace(left(coalesce(p_query, ''), 80), '\D', '', 'g'); v_phone text;
begin
  if length(v) < 2 then return; end if;
  select array_agg('%' || replace(replace(replace(x, '\', '\\'), '%', '\%'), '_', '\_') || '%') into w from unnest(string_to_array(v, ' ')) x;
  v_phone := case when length(v_digits) >= 4 and v ~ '^[\d+ ().-]+$' then '%' || v_digits || '%' end;
  return query (select 'lead'::text, t.id, t.name, concat_ws(', ', nullif(t.phone, ''), nullif(t.email, ''), nullif(t.interest, '')) from public.leads t
    where t.tenant_id = p_tenant and (concat_ws(' ', t.name, t.email, t.city, t.interest) ilike all (w) or t.phone_key like v_phone) order by t.updated_at desc limit 6);
  return query (select 'task'::text, t.id, t.title, case when t.status = 'done' then 'Done' when t.due_day is not null then 'Due ' || to_char(t.due_day, 'FMDD Mon YYYY') else '' end from public.tasks t
    where t.tenant_id = p_tenant and concat_ws(' ', t.title, t.details) ilike all (w) order by t.status = 'done', t.updated_at desc limit 6);
  return query (select 'post'::text, t.id, t.title, coalesce(to_char(t.scheduled_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'), '') from public.social_posts t
    where t.tenant_id = p_tenant and t.status <> 'archived' and concat_ws(' ', t.title, t.brief ->> 'message') ilike all (w) order by t.updated_at desc limit 6);
  return query (select case t.platform when 'meta_ads' then 'meta_ad' else 'google_ad' end, t.id, t.name, to_char(t.from_day, 'FMDD Mon YYYY') from public.ad_plans t
    where t.tenant_id = p_tenant and t.status <> 'archived' and concat_ws(' ', t.name, t.brief ->> 'about') ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'poster'::text, t.id, t.name, ''::text from public.designs t
    where t.tenant_id = p_tenant and t.status <> 'archived' and concat_ws(' ', t.name, t.brief ->> 'message', t.brief ->> 'headline') ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'page'::text, t.id, t.name, '/p/' || t.slug from public.landing_pages t
    where t.tenant_id = p_tenant and concat_ws(' ', t.name, t.slug) ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'file'::text, t.id, t.name, initcap(t.kind) from public.brand_assets t
    where t.tenant_id = p_tenant and t.status = 'ready' and concat_ws(' ', t.name, t.about, array_to_string(t.tags, ' ')) ilike all (w) order by t.created_at desc limit 6);
  return query (select 'plan'::text, t.id, t.title, to_char(t.from_day, 'FMDD Mon YYYY') from public.calendar_entries t
    where t.tenant_id = p_tenant and concat_ws(' ', t.title, t.notes) ilike all (w) order by t.from_day desc limit 6);
  return query (select 'brand'::text, t.id, t.name, case when t.status = 'archived' then 'Archived' else '' end from public.brands t where t.tenant_id = p_tenant and t.name ilike all (w) order by t.status, t.name limit 6);
  return query (select 'project'::text, t.brand_id, t.name, b.name from public.projects t join public.brands b on b.id = t.brand_id where t.tenant_id = p_tenant and t.name ilike all (w) order by t.name limit 6);
  return query (select 'site'::text, t.id, regexp_replace(t.url, '^https?://(www\.)?', ''), ''::text from public.sites t where t.tenant_id = p_tenant and t.url ilike all (w) order by t.url limit 6);
  return query (select 'ticket'::text, t.id, t.subject, '#' || t.number from public.support_tickets t where t.tenant_id = p_tenant and concat_ws(' ', t.subject, '#' || t.number) ilike all (w) order by t.updated_at desc limit 6);
end $function$
;

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('plan-an-ad', 'guides', 'Plan a Meta or Google ad', 'Write the ad, get the budget approved, run it yourself, and see what the results say.', 5, 'You need Meta Ads Planning or Google Ads Planning in your plan. Vorynto AI doesn’t connect to your advertising accounts, so it can’t start, stop or change an ad.

1. Open Meta Ads Planning or Google Ads Planning and choose New plan.
2. Describe what you’re advertising, then add the places, the daily budget and the dates.
3. Choose Write the ad with AI, which uses one AI credit, or start from your own words for free.
4. Check the words, then send the plan for approval.

## Who can approve it

Someone who can approve work and also change advertising budgets. That is the owner, an administrator or a marketing manager, unless your company has changed its roles. If anything in the plan changes, it has to be approved again.

## Running the ad

Once it’s approved, the plan shows the steps for Meta Ads Manager or Google Ads, with every line ready to copy. Start the ad there, then choose I’ve started it here. When you stop it, stop it there first.

## Entering results

About once a week, copy the amount spent, times shown, clicks and results into the plan. The amount also counts in Analytics, so don’t add it there again.

- With less than 7 days of results, it only says that it’s too early.
- Results from the last three days are left out when judging cost, because some arrive late.
- To compare cost, fill in the most a result is worth to you when you make the plan.', true);
