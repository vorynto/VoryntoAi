-- Posts that go out by themselves on a company's own Facebook Page and Instagram account, and leads from that Page's forms.
-- No token is kept here. A company shares its Page with our Meta business, and only the worker holds our key.
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  channel text not null check (channel in ('facebook','instagram')),
  kind text not null check (kind in ('practice','meta')),
  name text not null check (length(name) between 1 and 80),
  page_id text check (page_id ~ '^\d{5,30}$'),       -- the Facebook Page, which Instagram is reached through as well
  account_id text check (account_id ~ '^\d{5,30}$'), -- where posts go: the Page itself, or the Instagram account
  is_on boolean not null default false,              -- a person in the company turns a real account on
  on_since timestamptz not null default now(),       -- posts dated before this stay with people
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (brand_id, channel),
  unique (channel, account_id),
  check ((kind = 'meta') = (page_id is not null and account_id is not null)),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index social_accounts_brand_idx on public.social_accounts (tenant_id, brand_id);
create index social_accounts_maker_idx on public.social_accounts (created_by);
create trigger social_accounts_touch before update on public.social_accounts for each row execute function app.touch_updated_at();
create trigger social_accounts_lock_tenant before update on public.social_accounts for each row execute function app.lock_tenant_id();

alter table public.social_deliveries drop constraint social_deliveries_method_check, add constraint social_deliveries_method_check check (method in ('manual','auto')),
  add column created_at timestamptz not null default now(),
  -- idle: may go by itself. held: a person took over. unsure: it may be out, so a person has to look. practised: nothing left.
  add column state text not null default 'idle' check (state in ('idle','sending','held','failed','unsure','practised')),
  add column send_at timestamptz,      -- someone pressed "Post it now"
  add column next_at timestamptz,
  add column attempts int not null default 0,
  add column lock uuid,
  add column sending_at timestamptz,
  add column container text,           -- Instagram prepares a post first. The same one can't be published twice.
  add column error text;
create index social_deliveries_work_idx on public.social_deliveries (state, next_at) where status = 'pending';

create function app.require_social_setup(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'integrations.manage', p_brand);
  if not app.feature_access(p_tenant, 'module.social') then raise exception 'FEATURE_LOCKED:module.social' using errcode = '42501'; end if;
end $$;
/* When this delivery is due to go by itself. Null: it stays with people. */
create function app.auto_time(p public.social_posts, d public.social_deliveries, a public.social_accounts) returns timestamptz language sql immutable set search_path = '' as $$
  select case when p.status = 'approved' and d.status = 'pending' and d.state in ('idle','sending') and a.is_on then coalesce(d.send_at, case when p.scheduled_at >= a.on_since then p.scheduled_at end) end
$$;
create function app.settle_post(p_post uuid) returns void language sql security definer set search_path = '' as $$
  update public.social_posts set status = (select case when bool_or(status = 'pending') then 'approved' when bool_or(status = 'posted') then 'posted' else 'skipped' end from public.social_deliveries where post_id = p_post)
    where id = p_post and status in ('approved','posted','skipped')
$$;

-- ---------------------------------------------------------------- people
/* Practice accounts go through the motions when a post is due. Nothing leaves, and nothing is marked as posted. */
create function public.start_social_practice(p_tenant uuid, p_brand uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_social_setup(p_tenant, p_brand);
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  insert into public.social_accounts (tenant_id, brand_id, channel, kind, name, is_on, created_by)
    select p_tenant, p_brand, c, 'practice', 'Practice', true, auth.uid() from unnest(array['facebook','instagram']) c on conflict (brand_id, channel) do nothing;
  perform app.audit(p_tenant, 'social.practice_started', 'brand', p_brand::text, '{}');
end $$;
create function app.open_social_account(p_account uuid) returns public.social_accounts language plpgsql security definer set search_path = '' as $$
declare a public.social_accounts;
begin
  select * into a from public.social_accounts where id = p_account for update;
  if not found or not app.is_member(a.tenant_id) or not app.can_access_brand(a.tenant_id, a.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_social_setup(a.tenant_id, a.brand_id);
  return a;
end $$;
create function public.set_social_account(p_account uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare a public.social_accounts := app.open_social_account(p_account);
begin
  if p_on is null or p_on = a.is_on then return; end if;
  update public.social_accounts set is_on = p_on, on_since = case when p_on then now() else on_since end where id = a.id;
  perform app.audit(a.tenant_id, case when p_on then 'social.auto_on' else 'social.auto_off' end, 'social_account', a.id::text, jsonb_build_object('name', a.name, 'channel', a.channel));
end $$;
create function public.remove_social_account(p_account uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.social_accounts := app.open_social_account(p_account);
begin
  delete from public.social_accounts where id = a.id;
  perform app.audit(a.tenant_id, 'social.account_removed', 'social_account', a.id::text, jsonb_build_object('name', a.name, 'channel', a.channel, 'kind', a.kind));
end $$;
/* One channel of an approved post, now. */
create function public.send_post_now(p_post uuid, p_channel text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.social_posts; a public.social_accounts; d public.social_deliveries;
begin
  select * into p from public.social_posts where id = p_post for update;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(p.tenant_id, 'social.publish', p.brand_id);
  if not app.feature_access(p.tenant_id, 'module.social') then raise exception 'FEATURE_LOCKED:module.social' using errcode = '42501'; end if;
  if p.status <> 'approved' then raise exception 'POST_NOT_APPROVED'; end if;
  select * into a from public.social_accounts where brand_id = p.brand_id and channel = p_channel and is_on;
  if not found then raise exception 'ACCOUNT_OFF'; end if;
  select * into d from public.social_deliveries where post_id = p.id and channel = p_channel for update;
  if not found or d.status <> 'pending' then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if d.state = 'sending' then raise exception 'POST_SENDING'; end if;
  if a.kind = 'practice' then update public.social_deliveries set state = 'practised', send_at = null, error = null where id = d.id; return; end if;
  perform app.count_post(p);
  update public.social_deliveries set state = 'idle', send_at = now(), next_at = null, attempts = 0, error = null, settled_by = auth.uid() where id = d.id;
  perform app.audit(p.tenant_id, 'post.send_now', 'post', p.id::text, jsonb_build_object('name', p.title, 'channel', p_channel));
end $$;
create function public.admin_connect_page(p_tenant uuid, p_brand uuid, p_name text, p_page_id text, p_instagram_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v_instagram text := nullif(trim(coalesce(p_instagram_id, '')), '');
begin
  perform app.require_platform('companies.manage');
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if not app.feature_access(p_tenant, 'module.social') then raise exception 'FEATURE_LOCKED:module.social' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 or coalesce(p_page_id, '') !~ '^\d{5,30}$' or v_instagram !~ '^\d{5,30}$' then raise exception 'INVALID_ACCOUNT'; end if;
  if exists (select 1 from public.social_accounts where kind = 'meta' and (brand_id = p_brand or page_id = p_page_id or account_id = v_instagram)) then raise exception 'ACCOUNT_TAKEN'; end if;
  delete from public.social_accounts where brand_id = p_brand and kind = 'practice';
  insert into public.social_accounts (tenant_id, brand_id, channel, kind, name, page_id, account_id, created_by) values (p_tenant, p_brand, 'facebook', 'meta', trim(p_name), p_page_id, p_page_id, auth.uid());
  if v_instagram is not null then insert into public.social_accounts (tenant_id, brand_id, channel, kind, name, page_id, account_id, created_by) values (p_tenant, p_brand, 'instagram', 'meta', trim(p_name), p_page_id, v_instagram, auth.uid()); end if;
  perform app.audit(p_tenant, 'social.page_connected', 'brand', p_brand::text, jsonb_build_object('name', trim(p_name), 'instagram', v_instagram is not null), 'platform_staff');
end $$;

-- ---------------------------------------------------------------- the worker
create function public.claim_social_post() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_lock uuid := gen_random_uuid(); v public.social_post_versions;
begin
  loop
    select d.id, p.id as post, p.tenant_id, p.current_version_id, a.channel, a.page_id, a.account_id, d.container into r
      from public.social_deliveries d join public.social_posts p on p.id = d.post_id join public.social_accounts a on a.brand_id = p.brand_id and a.channel = d.channel
        join public.tenants t on t.id = p.tenant_id join public.brands b on b.id = p.brand_id
      where a.kind = 'meta' and d.state = 'idle' and d.status = 'pending' and (d.next_at is null or d.next_at <= now()) and t.status = 'active' and b.status = 'active'
        and app.auto_time(p, d, a) <= now() and app.auto_time(p, d, a) > now() - interval '6 hours'
      order by app.auto_time(p, d, a) limit 1 for update of d, p skip locked;
    if not found then return null; end if;
    exit when app.feature_access(r.tenant_id, 'module.social');
    update public.social_deliveries set state = 'held' where id = r.id;
  end loop;
  update public.social_deliveries set state = 'sending', lock = v_lock, sending_at = now(), attempts = attempts + 1 where id = r.id;
  select * into v from public.social_post_versions where id = r.current_version_id;
  return jsonb_build_object('id', r.id, 'token', v_lock, 'tenant', r.tenant_id, 'channel', r.channel, 'page', r.page_id, 'account', r.account_id, 'container', r.container, 'caption', coalesce(v.captions ->> r.channel, ''),
    'photo', (select storage_path from public.brand_assets where id = v.asset_id),
    'document', (select document from public.design_versions where id = v.design_version_id),
    'assets', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.storage_path)), '[]') from public.design_versions g join public.brand_assets x on x.id = any (g.asset_ids) where g.id = v.design_version_id));
end $$;
/* Kept before publishing, so a retry asks about this one instead of making another. */
create function public.note_post_container(p_delivery uuid, p_token uuid, p_container text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.social_deliveries set container = left(p_container, 60) where id = p_delivery and lock = p_token and state = 'sending';
  return found;
end $$;
create function app.tell_post_failed(p public.social_posts, d public.social_deliveries) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify(p.tenant_id, coalesce(d.settled_by, p.scheduled_by, p.created_by), 'post', 'post_failed', 'post-failed:' || d.id || ':' || extract(epoch from now())::bigint,
    jsonb_build_object('title', p.title, 'post', p.id, 'channel', (select name from public.social_channels where key = d.channel)), 'post_failed', null);
end $$;
/* p_outcome: posted, failed, unsure (it may be out, so it is never tried again by itself) or later (safe to try again). */
create function public.finish_social_post(p_delivery uuid, p_token uuid, p_outcome text, p_url text, p_error text) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.social_posts; d public.social_deliveries; v_state text;
begin
  select * into p from public.social_posts where id = (select post_id from public.social_deliveries where id = p_delivery) for update;
  select * into d from public.social_deliveries where id = p_delivery for update;
  if not found or d.state <> 'sending' or d.lock is distinct from p_token then return false; end if;
  if p_outcome = 'posted' then
    update public.social_deliveries set status = 'posted', state = 'idle', method = 'auto', url = case when length(p_url) <= 500 and p_url ~ '^https://[^[:space:]]+$' then p_url end, settled_by = null, settled_at = now(), lock = null, send_at = null, error = null where id = d.id;
    perform app.settle_post(p.id);
    perform app.audit(p.tenant_id, 'post.posted', 'post', p.id::text, jsonb_build_object('name', p.title, 'channel', d.channel, 'automatic', true), 'automation');
    return true;
  end if;
  v_state := case when p_outcome = 'later' and d.attempts < 7 then 'idle' when p_outcome = 'unsure' then 'unsure' else 'failed' end;
  update public.social_deliveries set state = v_state, lock = null, error = left(coalesce(p_error, 'unknown'), 60), next_at = now() + make_interval(mins => (2 ^ least(d.attempts, 6))::int) where id = d.id;
  if v_state <> 'idle' then
    perform app.tell_post_failed(p, d);
    update public.social_posts set reminded_at = coalesce(reminded_at, now()) where id = p.id;
  end if;
  return true;
end $$;
/* Every five minutes: practice accounts go through the motions, and nothing that got stuck is left waiting in silence. */
create function public.run_auto_posts() returns int language plpgsql security definer set search_path = '' as $$
declare r record; p public.social_posts; d public.social_deliveries; n int := 0;
begin
  update public.social_deliveries x set state = 'practised', send_at = null from public.social_posts q, public.social_accounts a
    where q.id = x.post_id and a.brand_id = q.brand_id and a.channel = x.channel and a.kind = 'practice' and x.state = 'idle' and x.status = 'pending' and app.auto_time(q, x, a) <= now();
  get diagnostics n = row_count;
  -- A worker stopped halfway. Instagram's prepared post can be asked about; anything else may be out.
  for r in select x.id, x.post_id, x.container from public.social_deliveries x where x.state = 'sending' and x.sending_at < now() - interval '15 minutes' loop
    select * into p from public.social_posts where id = r.post_id for update;
    select * into d from public.social_deliveries where id = r.id and state = 'sending' for update; continue when not found;
    update public.social_deliveries set state = case when d.channel = 'instagram' then 'idle' else 'unsure' end, lock = null, error = 'worker_lost' where id = d.id;
    if d.channel <> 'instagram' then perform app.tell_post_failed(p, d); end if; n := n + 1;
  end loop;
  -- Six hours late is too late to post without asking.
  for r in select x.id, x.post_id from public.social_deliveries x join public.social_posts q on q.id = x.post_id join public.social_accounts a on a.brand_id = q.brand_id and a.channel = x.channel
      where a.kind = 'meta' and x.state = 'idle' and x.status = 'pending' and app.auto_time(q, x, a) <= now() - interval '6 hours' and app.auto_time(q, x, a) > now() - interval '3 days'
        and x.created_at < app.auto_time(q, x, a) + interval '6 hours' limit 500 loop
    select * into p from public.social_posts where id = r.post_id for update;
    select * into d from public.social_deliveries where id = r.id and state = 'idle' and status = 'pending' for update; continue when not found;
    update public.social_deliveries set state = 'failed', error = 'late' where id = d.id; perform app.tell_post_failed(p, d); n := n + 1;
  end loop;
  delete from public.lead_fetches where state <> 'waiting' and created_at < now() - interval '90 days';
  return n;
end $$;

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
-- Nobody changes a post during the seconds it is on its way out. What a person settled is never sent again by itself.
select pg_temp.swap('app.reopen_post(public.social_posts)', array[['begin
  if p.status not in', 'begin
  if exists (select 1 from public.social_deliveries where post_id = p.id and state = ''sending'') then raise exception ''POST_SENDING''; end if;
  if p.status not in']]);
select pg_temp.swap('public.archive_post(uuid)', array[['if p.status = ''generating'' then raise exception ''POST_CLOSED''; end if;', 'if p.status = ''generating'' then raise exception ''POST_CLOSED''; end if;
  if exists (select 1 from public.social_deliveries where post_id = p.id and state = ''sending'') then raise exception ''POST_SENDING''; end if;']]);
select pg_temp.swap('public.record_delivery(uuid,text,text,text)', array[
  ['if p_status = ''posted'' then perform app.count_post(p); end if;', 'if exists (select 1 from public.social_deliveries where post_id = p.id and channel = p_channel and state = ''sending'') then raise exception ''POST_SENDING''; end if;
  if p_status = ''posted'' then perform app.count_post(p); end if;'],
  ['update public.social_deliveries set status = p_status,', 'update public.social_deliveries set status = p_status, state = ''held'', method = ''manual'', send_at = null, next_at = null, container = null, error = null,']]);
-- A new date gives a failed or held channel another turn. One that may be out already waits for a person.
select pg_temp.swap('app.set_post_time(public.social_posts,timestamptz)', array[['update public.social_posts set scheduled_at = p_at,', 'update public.social_deliveries set state = ''idle'', send_at = null, next_at = null, attempts = 0, error = null where post_id = p.id and status = ''pending'' and state in (''idle'',''held'',''failed'',''practised'');
  update public.social_posts set scheduled_at = p_at,']]);
-- No reminder when every channel goes by itself.
select pg_temp.swap('public.run_post_reminders()', array[['and p.scheduled_at > now() - interval ''1 day''', 'and p.scheduled_at > now() - interval ''1 day''
             and exists (select 1 from public.social_deliveries d left join public.social_accounts a on a.brand_id = p.brand_id and a.channel = d.channel and a.kind = ''meta'' where d.post_id = p.id and d.status = ''pending'' and (a.id is null or app.auto_time(p, d, a) is null))']]);

-- ---------------------------------------------------------------- Facebook and Instagram lead forms
alter table public.lead_sources drop constraint lead_sources_kind_check, add constraint lead_sources_kind_check check (kind in ('google_ads','api','meta_ads')),
  drop constraint lead_sources_last_result_check, add constraint lead_sources_last_result_check check (last_result in ('ok','test','same','limit','closed','invalid','unread')),
  add column account_id uuid, add unique (account_id), add check ((kind = 'meta_ads') = (account_id is not null)), add foreign key (tenant_id, account_id) references public.social_accounts (tenant_id, id) on delete cascade;
grant select (account_id) on public.lead_sources to authenticated;
-- Meta says only that a lead exists. The worker then reads it. No answers are kept here.
create table public.lead_fetches (
  tenant_id uuid not null,
  source_id uuid not null,
  external_id text not null check (external_id ~ '^\d{1,40}$'),
  state text not null default 'waiting' check (state in ('waiting','done','failed')),
  next_at timestamptz not null default now(),
  attempts int not null default 0,
  lock uuid,
  error text,
  created_at timestamptz not null default now(),
  primary key (source_id, external_id),
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id) on delete cascade
);
create index lead_fetches_tenant_idx on public.lead_fetches (tenant_id, source_id);
create index lead_fetches_work_idx on public.lead_fetches (next_at) where state = 'waiting';
create trigger lead_fetches_lock_tenant before update on public.lead_fetches for each row execute function app.lock_tenant_id();

select pg_temp.swap('public.save_lead_source(uuid,uuid,uuid,text,text,uuid,boolean)', array[
  ['declare s public.lead_sources;', 'declare v_account uuid; s public.lead_sources;'],
  ['p_kind not in (''google_ads'',''api'')', 'p_kind not in (''google_ads'',''api'',''meta_ads'')'],
  ['perform app.require_crm(p_tenant, p_brand, ''leads.manage'');
  end if;', 'perform app.require_crm(p_tenant, p_brand, ''leads.manage'');
    if p_kind = ''meta_ads'' then
      select id into v_account from public.social_accounts where tenant_id = p_tenant and brand_id = p_brand and channel = ''facebook'' and kind = ''meta''; if not found then raise exception ''PAGE_NOT_CONNECTED''; end if;
      if exists (select 1 from public.lead_sources where account_id = v_account) then raise exception ''PAGE_HAS_SOURCE''; end if;
    end if;
  end if;'],
  ['(tenant_id, brand_id, kind, name, key_hash, key_end, assigned_to, is_open, created_by)', '(tenant_id, brand_id, kind, name, key_hash, key_end, assigned_to, is_open, created_by, account_id)'],
  ['p_assign_to, true, auth.uid())', 'p_assign_to, true, auth.uid(), v_account)'],
  ['''key'', v_key', '''key'', case when s.kind <> ''meta_ads'' then v_key end']]);
select pg_temp.swap('public.new_lead_source_key(uuid)', array[['begin', 'begin
  if s.kind = ''meta_ads'' then raise exception ''NOT_FOUND'' using errcode = ''P0002''; end if;']]);
-- Only our own worker reads Meta's leads, so there is no key to compare. Calls from outside always name another kind.
select pg_temp.swap('public.receive_lead(uuid,text,text,text,jsonb,text,text,text,boolean)', array[
  ['kind = p_kind and key_hash = app.key_hash(p_key)', 'kind = p_kind and (key_hash = app.key_hash(p_key) or (kind = ''meta_ads'' and p_key is null))'],
  ['case when s.kind = ''google_ads'' then ''google_ads''', 'case when s.kind in (''google_ads'',''meta_ads'') then s.kind']]);
drop function pg_temp.swap(text, text[]);

/* From Meta's webhook: somebody filled in a form. False when no company here takes that Page's leads. */
create function public.meta_lead_news(p_page text, p_lead text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lead_fetches (tenant_id, source_id, external_id) select s.tenant_id, s.id, p_lead from public.lead_sources s join public.social_accounts a on a.id = s.account_id where a.page_id = p_page on conflict do nothing;
  return exists (select 1 from public.lead_fetches f join public.lead_sources s on s.id = f.source_id join public.social_accounts a on a.id = s.account_id where a.page_id = p_page and f.external_id = p_lead);
end $$;
create function public.claim_meta_lead() returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.lead_fetches; v_lock uuid := gen_random_uuid();
begin
  select * into f from public.lead_fetches where state = 'waiting' and next_at <= now() order by next_at for update skip locked limit 1;
  if not found then return null; end if;
  update public.lead_fetches set lock = v_lock, attempts = attempts + 1, next_at = now() + interval '5 minutes' where source_id = f.source_id and external_id = f.external_id;
  return jsonb_build_object('source', f.source_id, 'lead', f.external_id, 'token', v_lock, 'page', (select a.page_id from public.lead_sources s join public.social_accounts a on a.id = s.account_id where s.id = f.source_id));
end $$;
/* p_outcome: read, failed or later. A lead over the plan's limit is asked for again for a month, because Meta keeps it. */
create function public.finish_meta_lead(p_source uuid, p_external text, p_token uuid, p_outcome text, p_lead jsonb, p_message text, p_error text) returns text language plpgsql security definer set search_path = '' as $$
declare f public.lead_fetches; v text;
begin
  select * into f from public.lead_fetches where source_id = p_source and external_id = p_external for update;
  if not found or f.state <> 'waiting' or f.lock is distinct from p_token then return 'dropped'; end if;
  if p_outcome = 'read' then v := public.receive_lead(p_source, 'meta_ads', null, p_external, p_lead, 'meta_ads', p_message, 'Sent their details through a Facebook or Instagram lead form', false); end if;
  if v = 'limit' and f.created_at > now() - interval '30 days' then update public.lead_fetches set lock = null, next_at = now() + interval '6 hours', error = 'limit' where source_id = p_source and external_id = p_external;
  elsif p_outcome = 'later' and f.attempts < 12 then update public.lead_fetches set lock = null, next_at = now() + make_interval(mins => (2 ^ least(f.attempts, 8))::int), error = left(p_error, 60) where source_id = p_source and external_id = p_external;
  else
    update public.lead_fetches set lock = null, state = case when v is null then 'failed' else 'done' end, error = left(coalesce(p_error, v), 60) where source_id = p_source and external_id = p_external;
    if v is null then update public.lead_sources set last_at = now(), last_result = 'unread' where id = p_source; end if;
  end if;
  return coalesce(v, p_outcome);
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['social_accounts','lead_fetches'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('require_social_setup','auto_time','settle_post','open_social_account','tell_post_failed'))
       or (n.nspname = 'public' and p.proname in ('start_social_practice','set_social_account','remove_social_account','send_post_now','admin_connect_page','claim_social_post','note_post_container','finish_social_post','run_auto_posts','meta_lead_news','claim_meta_lead','finish_meta_lead')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname in ('start_social_practice','set_social_account','remove_social_account','send_post_now','admin_connect_page') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant select on public.social_accounts to authenticated;
create policy social_accounts_read on public.social_accounts for select to authenticated using (app.can(tenant_id, 'social.view', brand_id) or app.has_support_access(tenant_id));

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('automatic-posting', 'guides', 'Let approved posts go out by themselves', 'Try automatic posting for Facebook and Instagram, and what happens when a post can’t go out.', 6, 'Posts you have approved and dated can go out by themselves on Facebook and Instagram. Other channels stay with you: you get a reminder when they are due.

## Try it first

1. Open Social media, then Automatic posting, and start practising for a brand.
2. Approve a post with a date. When its time comes, the post says it would have gone out.

Practice never publishes anything, and the post stays on your list until you post it yourself.

## With your own Page

Automatic posting on real accounts needs Meta’s approval and is set up with our team. Once your Page is connected, an administrator switches it on. Posts dated before that stay with you.

- Only the approved version goes out. Changing a post takes its approval away.
- Instagram needs a picture that is not too tall or too wide. Square and portrait posters fit. Stories do not.
- If a post can’t go out, you are told, and you can try again or post it yourself.
- If we can’t tell whether it went out, we never send it twice. Look at your page, then mark it.', true)
on conflict (slug) do nothing;
