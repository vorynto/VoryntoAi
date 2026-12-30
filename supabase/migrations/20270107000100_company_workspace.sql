-- Company workspace: a fuller brand guide, a marketing calendar, and website checks (SEO).

-- ---------------------------------------------------------------- brand guide
-- What anyone writing for the brand should know. AI writers are given the same words.
alter table public.brands
  add column sells text not null default '' check (length(sells) <= 1000),
  add column audience text not null default '' check (length(audience) <= 1000),
  add column strengths text not null default '' check (length(strengths) <= 1000),
  add column words_to_use text not null default '' check (length(words_to_use) <= 500),
  add column words_to_avoid text not null default '' check (length(words_to_avoid) <= 500), -- separated by commas or new lines
  add column rules text not null default '' check (length(rules) <= 1000);
grant update (sells, audience, strengths, words_to_use, words_to_avoid, rules) on public.brands to authenticated;

-- ---------------------------------------------------------------- calendar
-- Posts, tasks, follow-ups already have dates of their own. This holds what has no other home: campaigns, events, meetings, deadlines.
create table public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid,
  kind text not null check (kind in ('campaign','event','meeting','deadline')),
  title text not null check (length(title) between 1 and 160),
  notes text not null default '' check (length(notes) <= 2000),
  from_day date not null,
  to_day date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_day between from_day and from_day + 366),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index calendar_entries_days_idx on public.calendar_entries (tenant_id, from_day, to_day);
create trigger calendar_entries_touch before update on public.calendar_entries for each row execute function app.touch_updated_at();
create trigger calendar_entries_lock_tenant before update on public.calendar_entries for each row execute function app.lock_tenant_id();

/* Whoever plans the team's tasks plans the calendar. */
create function public.save_calendar_entry(p_tenant uuid, p_entry uuid, p_brand uuid, p_kind text, p_title text, p_notes text, p_from date, p_to date) returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.calendar_entries; v_title text := trim(coalesce(p_title, '')); v_to date := coalesce(p_to, p_from);
begin
  if p_entry is not null then
    select * into e from public.calendar_entries where id = p_entry and tenant_id = p_tenant for update;
    if not found or not app.is_member(p_tenant) or (e.brand_id is not null and not app.can_access_brand(p_tenant, e.brand_id)) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    perform app.require_tasks(p_tenant, e.brand_id);
  end if;
  perform app.require_tasks(p_tenant, p_brand);
  if p_brand is not null and not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if length(v_title) not between 1 and 160 then raise exception 'ENTRY_TITLE_REQUIRED'; end if;
  if p_from is null or p_from not between current_date - 1830 and current_date + 1830 or v_to not between p_from and p_from + 366 then raise exception 'INVALID_ENTRY_DAYS'; end if;
  if p_entry is null then
    if (select count(*) from public.calendar_entries where tenant_id = p_tenant) >= 5000 then raise exception 'TOO_MANY_ENTRIES'; end if;
    insert into public.calendar_entries (tenant_id, brand_id, kind, title, notes, from_day, to_day, created_by) values (p_tenant, p_brand, p_kind, v_title, trim(coalesce(p_notes, '')), p_from, v_to, auth.uid()) returning * into e;
  else
    update public.calendar_entries set brand_id = p_brand, kind = p_kind, title = v_title, notes = trim(coalesce(p_notes, '')), from_day = p_from, to_day = v_to where id = e.id;
  end if;
  return e.id;
end $$;
create function public.delete_calendar_entry(p_entry uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e public.calendar_entries;
begin
  select * into e from public.calendar_entries where id = p_entry for update;
  if not found or not app.is_member(e.tenant_id) or (e.brand_id is not null and not app.can_access_brand(e.tenant_id, e.brand_id)) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_tasks(e.tenant_id, e.brand_id);
  delete from public.calendar_entries where id = e.id;
  perform app.audit(e.tenant_id, 'calendar.deleted', 'calendar_entry', e.id::text, jsonb_build_object('title', e.title));
end $$;

-- ---------------------------------------------------------------- website checks
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  url text not null check (url ~ '^https?://[a-z0-9.-]{3,250}(:[0-9]{1,5})?$'), -- the front door only. The worker decides what it may connect to
  topics text[] not null default '{}' check (cardinality(topics) <= 30),
  confirmed_by uuid references public.profiles (id) on delete set null, -- who said the company may check this website
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, brand_id, url),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create trigger sites_lock_tenant before update on public.sites for each row execute function app.lock_tenant_id();

create table public.site_checks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  site_id uuid not null,
  status text not null default 'running' check (status in ('running','done','failed','cancelled')),
  failure text,
  topics text[] not null default '{}',      -- as they were when it ran
  answers jsonb not null default '[]',      -- per topic: the page that covers it, and where the words are
  pages int not null default 0,             -- opened
  known int not null default 0,             -- found, including those not opened
  stopped text check (stopped in ('limit','time','busy')), -- why it did not open every page
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (tenant_id, id),
  foreign key (tenant_id, site_id) references public.sites (tenant_id, id) on delete cascade
);
create index site_checks_site_idx on public.site_checks (site_id, created_at desc);
create unique index site_checks_one_idx on public.site_checks (site_id) where status = 'running';

create table public.site_pages (
  tenant_id uuid not null,
  check_id uuid not null,
  position int not null,
  url text not null check (length(url) <= 2000),
  status int not null,                      -- the HTTP answer. 0: no answer
  title text not null default '',
  words int not null default 0,
  ms int not null default 0,
  problems int not null default 0,
  primary key (check_id, position),
  foreign key (tenant_id, check_id) references public.site_checks (tenant_id, id) on delete cascade
);
create table public.site_issues (
  tenant_id uuid not null,
  check_id uuid not null,
  code text not null check (code ~ '^[a-z_]{3,40}$'),
  severity text not null check (severity in ('high','medium','low')),
  count int not null check (count > 0),
  items jsonb not null default '[]',        -- the first pages it was found on
  primary key (check_id, code),
  foreign key (tenant_id, check_id) references public.site_checks (tenant_id, id) on delete cascade
);
-- What people decided about an issue. Kept between checks.
create table public.site_issue_marks (
  tenant_id uuid not null,
  site_id uuid not null,
  code text not null check (code ~ '^[a-z_]{3,40}$'),
  hidden boolean not null default false,
  task_id uuid references public.tasks (id) on delete set null,
  primary key (site_id, code),
  foreign key (tenant_id, site_id) references public.sites (tenant_id, id) on delete cascade
);
insert into public.platform_settings (key, value, is_public) values ('site_checks', '{"pages":100,"per_day":10}', false);
alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check'));

create function app.sees_site(p_site uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sites s where s.id = p_site and (app.can(s.tenant_id, 'seo.view', s.brand_id) or app.has_support_access(s.tenant_id)))
$$;
/* Locks a website the caller may manage. */
create function app.open_site(p_site uuid) returns public.sites language plpgsql security definer set search_path = '' as $$
declare s public.sites;
begin
  select * into s from public.sites where id = p_site for update;
  if not found or not app.can_access_brand(s.tenant_id, s.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(s.tenant_id, 'seo.manage', s.brand_id);
  return s;
end $$;
create function public.add_site(p_tenant uuid, p_brand uuid, p_url text, p_confirmed boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.require_brand(p_tenant, 'seo.manage', p_brand);
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if p_confirmed is not true then raise exception 'SITE_UNCONFIRMED'; end if;
  if p_url is null or p_url !~ '^https?://[a-z0-9.-]{3,250}(:[0-9]{1,5})?$' then raise exception 'INVALID_SITE'; end if;
  if (select count(*) from public.sites where tenant_id = p_tenant) >= 50 then raise exception 'TOO_MANY_SITES'; end if;
  if exists (select 1 from public.sites where tenant_id = p_tenant and brand_id = p_brand and url = p_url) then raise exception 'SITE_EXISTS'; end if;
  insert into public.sites (tenant_id, brand_id, url, confirmed_by) values (p_tenant, p_brand, p_url, auth.uid()) returning id into v;
  perform app.audit(p_tenant, 'site.added', 'site', v::text, jsonb_build_object('url', p_url, 'confirmed', true));
  return v;
end $$;
create function public.save_site_topics(p_site uuid, p_topics text[]) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sites := app.open_site(p_site); v text[];
begin
  select coalesce(array_agg(t order by n), '{}') into v from (select t, min(n) n from (select trim(x) t, n from unnest(p_topics) with ordinality u(x, n)) a where t <> '' group by t) b;
  if cardinality(v) > 30 or exists (select 1 from unnest(v) x where length(x) > 80) then raise exception 'INVALID_TOPICS'; end if;
  update public.sites set topics = v where id = s.id;
end $$;
create function public.delete_site(p_site uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sites; v uuid;
begin
  -- Job before site, the same order the worker uses.
  select j.id into v from public.ai_jobs j join public.site_checks c on c.id = j.entity_id where c.site_id = p_site and j.status in ('queued','running') for update of j;
  s := app.open_site(p_site);
  if v is not null then perform app.finish_job(v, 'cancelled', 'cancelled'); end if;
  delete from public.sites where id = s.id;
  perform app.audit(s.tenant_id, 'site.deleted', 'site', s.id::text, jsonb_build_object('url', s.url));
end $$;
create function public.request_site_check(p_site uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.sites := app.open_site(p_site); v uuid;
begin
  if not exists (select 1 from public.brands where id = s.brand_id and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(s.tenant_id::text || ':ai_jobs', 0));
  if exists (select 1 from public.site_checks where site_id = s.id and status = 'running') then raise exception 'SITE_BUSY'; end if;
  -- Counted per workspace, so removing a website and adding it again does not start the count over.
  if (select count(*) from public.ai_jobs where tenant_id = s.tenant_id and kind = 'site.check' and created_at > now() - interval '1 day') >= app.setting('site_checks', 'per_day')::int then raise exception 'SITE_CHECKS_TODAY'; end if;
  if (select count(*) from public.ai_jobs where tenant_id = s.tenant_id and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
  insert into public.site_checks (tenant_id, site_id, topics, created_by) values (s.tenant_id, s.id, s.topics, auth.uid()) returning id into v;
  insert into public.ai_jobs (tenant_id, brand_id, kind, entity_id, input, idempotency_key, created_by)
    values (s.tenant_id, s.brand_id, 'site.check', v, jsonb_build_object('url', s.url, 'topics', s.topics, 'pages', app.setting('site_checks', 'pages')::int), 'site-check:' || v, auth.uid());
  return v;
end $$;
create function public.cancel_site_check(p_check uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.site_checks; v uuid;
begin
  select id into v from public.ai_jobs where entity_id = p_check and kind = 'site.check' and status in ('queued','running') for update;
  select * into c from public.site_checks where id = p_check; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.open_site(c.site_id);
  if v is null then raise exception 'NOT_CANCELLABLE'; end if;
  perform app.finish_job(v, 'cancelled', 'cancelled');
end $$;
create function public.hide_site_issue(p_site uuid, p_code text, p_hidden boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sites := app.open_site(p_site);
begin
  insert into public.site_issue_marks (tenant_id, site_id, code, hidden) values (s.tenant_id, s.id, p_code, coalesce(p_hidden, false)) on conflict (site_id, code) do update set hidden = excluded.hidden;
end $$;
/* Makes a task for the team, once for each issue while that task is open. */
create function public.make_site_task(p_site uuid, p_code text, p_title text, p_details text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.sites := app.open_site(p_site); v uuid;
begin
  select m.task_id into v from public.site_issue_marks m join public.tasks t on t.id = m.task_id and t.status <> 'done' where m.site_id = s.id and m.code = p_code;
  if v is not null then return v; end if;
  v := public.save_task(s.tenant_id, null, 0, s.brand_id, p_title, p_details, 'normal', null, 'none', null, null);
  insert into public.site_issue_marks (tenant_id, site_id, code, task_id) values (s.tenant_id, s.id, p_code, v) on conflict (site_id, code) do update set task_id = excluded.task_id;
  return v;
end $$;

-- ---------------------------------------------------------------- worker
-- Changed from the social version: website checks have a result of their own to update.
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
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $$;

-- Changed from the social version: website checks, and the brand guide for writers.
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
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' else 'module.poster_design' end);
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
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p));
end $$;

create function public.complete_site_check(p_job uuid, p_token uuid, p_result jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; c public.site_checks;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'site.check' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into c from public.site_checks where id = j.entity_id for update;
  insert into public.site_pages (tenant_id, check_id, position, url, status, title, words, ms, problems)
    select c.tenant_id, c.id, n, left(x ->> 'url', 2000), (x ->> 'status')::int, left(coalesce(x ->> 'title', ''), 300), (x ->> 'words')::int, (x ->> 'ms')::int, (x ->> 'problems')::int from jsonb_array_elements(p_result -> 'pages') with ordinality u(x, n) where n <= 500;
  insert into public.site_issues (tenant_id, check_id, code, severity, count, items)
    select c.tenant_id, c.id, x ->> 'code', x ->> 'severity', (x ->> 'count')::int, x -> 'items' from jsonb_array_elements(p_result -> 'issues') x;
  update public.site_checks set status = 'done', finished_at = now(), answers = p_result -> 'answers', pages = jsonb_array_length(p_result -> 'pages'), known = (p_result ->> 'known')::int, stopped = p_result ->> 'stopped' where id = c.id;
  -- Ten are enough to see progress.
  delete from public.site_checks where site_id = c.site_id and status <> 'running' and id not in (select id from public.site_checks where site_id = c.site_id order by created_at desc limit 10);
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(c.tenant_id, 'site.checked', 'site', c.site_id::text, jsonb_build_object('pages', jsonb_array_length(p_result -> 'pages')), 'system', j.created_by);
  return true;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['calendar_entries','sites','site_checks','site_pages','site_issues','site_issue_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('sees_site','open_site'))
       or (n.nspname = 'public' and p.proname in ('save_calendar_entry','delete_calendar_entry','add_site','save_site_topics','delete_site','request_site_check','cancel_site_check','hide_site_issue','make_site_task','complete_site_check')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'complete_site_check' or f.proname = 'sees_site' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy calendar_entries_read on public.calendar_entries for select to authenticated using (case when brand_id is null then app.is_member(tenant_id) else app.can_access_brand(tenant_id, brand_id) end or app.has_support_access(tenant_id));
create policy sites_read on public.sites for select to authenticated using (app.can(tenant_id, 'seo.view', brand_id) or app.has_support_access(tenant_id));
create policy site_checks_read on public.site_checks for select to authenticated using (app.sees_site(site_id));
create policy site_issue_marks_read on public.site_issue_marks for select to authenticated using (app.sees_site(site_id));
create policy site_pages_read on public.site_pages for select to authenticated using (exists (select 1 from public.site_checks c where c.id = check_id));
create policy site_issues_read on public.site_issues for select to authenticated using (exists (select 1 from public.site_checks c where c.id = check_id));

update public.features set release_status = 'beta', description = 'Checks your website, lists what to fix first, and shows which topics it doesn’t cover yet.' where key = 'module.seo';

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('plan-on-the-calendar', 'guides', 'Plan your month on the calendar', 'See posts, tasks, follow-ups and campaigns together.', 5, 'Open Calendar in your workspace. It shows everything with a date that you are allowed to see: social posts, tasks, lead follow-ups, and anything you add yourself.

## Add a campaign, event, meeting or deadline

1. Choose Add to calendar.
2. Choose what it is, and give it a title and dates.
3. Choose a brand, or leave it for the whole company.

Choose anything on the calendar to open it. To move a post or task, open it and change its date there.', true),
('check-your-website', 'guides', 'Check your website', 'Find what to fix on your site, most important first.', 45, 'You need the SEO, AEO and GEO module in your plan.

1. Open SEO, AEO and GEO and add your website. Only add one that you may check.
2. Choose Check now. It opens your public pages slowly and changes nothing.
3. Read the list. Each fix says why it matters and how to do it.
4. Choose Make a task to give it to someone, or Hide if it doesn’t apply.
5. After the fixes, check again to see what is gone and what is new.

## Topics

List what customers ask for, one on each line, such as "wedding photography in Coimbatore". The next check shows which page covers each topic, and which topics no page covers.

Nobody can promise a position on Google. Fixing these things makes your site easier to find and read.', true)
on conflict (slug) do nothing;
