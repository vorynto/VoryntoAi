-- Social posts: captions for each channel, a calendar, approval, and a record of what was posted.
-- Posting is done by a person for now. social_deliveries is where automatic publishing will write its results.

-- Channel rules. needs_media: the channel does not accept a text-only post.
create table public.social_channels (
  key text primary key check (key ~ '^[a-z]{1,20}$'),
  name text not null,
  max_length int not null,
  needs_media boolean not null default false,
  sort_order int not null
);
insert into public.social_channels values
  ('instagram', 'Instagram',       2200, true,  1),
  ('facebook',  'Facebook',        5000, false, 2),
  ('linkedin',  'LinkedIn',        3000, false, 3),
  ('x',         'X',               4000, false, 4),   -- 280 without a paid X account; the interface warns
  ('whatsapp',  'WhatsApp status',  700, false, 5);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 160),
  brief jsonb not null default '{}',
  channels text[] not null check (cardinality(channels) between 1 and 10),
  status text not null default 'draft' check (status in ('generating','draft','in_review','changes_requested','approved','posted','skipped','failed','cancelled','archived')),
  failure text,
  current_version_id uuid,
  scheduled_at timestamptz,
  scheduled_by uuid references public.profiles (id) on delete set null,
  reminded_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index social_posts_calendar_idx on public.social_posts (tenant_id, scheduled_at);
create index social_posts_due_idx on public.social_posts (scheduled_at) where status = 'approved' and reminded_at is null;
create trigger social_posts_touch before update on public.social_posts for each row execute function app.touch_updated_at();
create trigger social_posts_lock_tenant before update on public.social_posts for each row execute function app.lock_tenant_id();

create table public.social_post_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  post_id uuid not null,
  number int not null,
  captions jsonb not null,               -- {"instagram": "...", ...}
  made_with text not null default '',    -- 'rules', or the provider key that wrote it; empty for a person
  -- At most one picture: an approved poster version, or a brand photo.
  design_id uuid,
  design_version_id uuid,
  asset_id uuid references public.brand_assets (id),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (post_id, number),
  unique (post_id, id),
  check (design_id is null or asset_id is null),
  check ((design_id is null) = (design_version_id is null)),
  foreign key (tenant_id, post_id) references public.social_posts (tenant_id, id) on delete cascade,
  foreign key (design_id, design_version_id) references public.design_versions (design_id, id)
);
create index social_post_versions_tenant_idx on public.social_post_versions (tenant_id, post_id);
create index social_post_versions_asset_idx on public.social_post_versions (asset_id) where asset_id is not null;
alter table public.social_posts add foreign key (id, current_version_id) references public.social_post_versions (post_id, id) deferrable initially deferred;
create trigger social_post_versions_immutable before update on public.social_post_versions for each row execute function app.deny_mutation();

create table public.social_deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  post_id uuid not null,
  channel text not null references public.social_channels (key),
  status text not null default 'pending' check (status in ('pending','posted','skipped')),
  method text not null default 'manual' check (method in ('manual')),
  url text check (url ~ '^https?://[^[:space:]]+$' and length(url) <= 500),
  settled_by uuid references public.profiles (id) on delete set null,
  settled_at timestamptz,
  unique (post_id, channel),
  foreign key (tenant_id, post_id) references public.social_posts (tenant_id, id) on delete cascade
);
create index social_deliveries_tenant_idx on public.social_deliveries (tenant_id);

-- ---------------------------------------------------------------- shared tables learn about posts
alter table public.approvals drop constraint approvals_entity_type_check, add constraint approvals_entity_type_check check (entity_type in ('design','post'));
alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write'));

create or replace function app.protect_used_asset() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.brands where id = old.brand_id)
     and (exists (select 1 from public.design_versions where asset_ids @> array[old.id])
       or exists (select 1 from public.social_post_versions where asset_id = old.id)) then raise exception 'ASSET_IN_USE'; end if;
  return old;
end $$;

create or replace function app.finish_job(p_job uuid, p_status text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  update public.ai_jobs set status = p_status, error = p_error, finished_at = now(), lock_token = null, locked_until = null
    where id = p_job and status in ('queued','running') returning * into j;
  if not found then return; end if;
  if p_status <> 'succeeded' then
    perform public.release_usage(j.reservation_id);
    if j.kind = 'poster.generate' then
      update public.designs set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $$;

-- Changed from the poster version: each kind of job checks its own module, and post jobs carry their channel rules.
create or replace function public.claim_ai_job(p_worker text, p_lease_seconds int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; r record;
begin
  -- A worker that died holds a lease that runs out. Its job is retried, then given up and refunded.
  for r in select * from public.ai_jobs where status = 'running' and locked_until < now() for update skip locked loop
    if r.attempts >= r.max_attempts then perform app.finish_job(r.id, 'failed', 'worker_lost');
    else update public.ai_jobs set status = 'queued', lock_token = null, locked_until = null where id = r.id; end if;
  end loop;
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - interval '12 hours' for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() order by run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' else 'module.poster_design' end);
    perform app.finish_job(j.id, 'failed', 'subscription_inactive');
  end loop;
  update public.ai_jobs set status = 'running', attempts = attempts + 1, locked_by = p_worker, lock_token = gen_random_uuid(),
    locked_until = now() + make_interval(secs => p_lease_seconds) where id = j.id returning * into j;
  return jsonb_build_object(
    'id', j.id, 'token', j.lock_token, 'kind', j.kind, 'attempt', j.attempts, 'tenant_id', j.tenant_id, 'input', j.input,
    'brand', (select jsonb_build_object('id', b.id, 'name', b.name, 'description', b.description, 'website', b.website, 'tone', b.tone_of_voice,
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

-- ---------------------------------------------------------------- helpers
/* Locks the post and checks the caller may change its content. */
create function app.edit_post(p_post uuid) returns public.social_posts language plpgsql security definer set search_path = '' as $$
declare p public.social_posts;
begin
  select * into p from public.social_posts where id = p_post for update;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, 'social.edit', p.brand_id);
  return p;
end $$;

/* Content is open for change until something has actually been posted. */
create function app.reopen_post(p public.social_posts) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p.status not in ('draft','in_review','changes_requested','approved','failed','cancelled')
     or exists (select 1 from public.social_deliveries where post_id = p.id and status = 'posted') then raise exception 'POST_CLOSED'; end if;
  update public.approvals set status = 'withdrawn', decided_by = auth.uid(), decided_at = now()
    where entity_type = 'post' and entity_id = p.id and status = 'pending';
  delete from public.social_deliveries where post_id = p.id;
end $$;

/* Checks the captions, then stores them as a new version with the picture they go with. */
create function app.add_post_version(p public.social_posts, p_captions jsonb, p_design uuid, p_asset uuid, p_made_with text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_design_version uuid; v_channels text[];
begin
  if jsonb_typeof(p_captions) is distinct from 'object' or octet_length(p_captions::text) > 100000 then raise exception 'INVALID_POST'; end if;
  select array_agg(k order by c.sort_order) into v_channels from jsonb_object_keys(p_captions) k left join public.social_channels c on c.key = k;
  if v_channels is null then raise exception 'CHANNEL_REQUIRED'; end if;
  if exists (select 1 from jsonb_each(p_captions) e left join public.social_channels c on c.key = e.key
             where c.key is null or jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > 5000) then raise exception 'INVALID_POST'; end if;
  if p_design is not null then
    -- Only an approved poster can go out, and the post keeps the version that was approved at this moment.
    select approved_version_id into v_design_version from public.designs
      where id = p_design and tenant_id = p.tenant_id and brand_id = p.brand_id and status <> 'archived';
    if not found then raise exception 'ASSET_NOT_FOUND'; end if;
    if v_design_version is null then raise exception 'POSTER_NOT_APPROVED'; end if;
  end if;
  if p_asset is not null and not exists (select 1 from public.brand_assets
      where id = p_asset and tenant_id = p.tenant_id and brand_id = p.brand_id and kind = 'photo') then raise exception 'ASSET_NOT_FOUND'; end if;
  if (select count(*) from public.social_post_versions where post_id = p.id) >= 200 then raise exception 'TOO_MANY_VERSIONS'; end if;
  insert into public.social_post_versions (tenant_id, post_id, number, captions, made_with, design_id, design_version_id, asset_id, created_by)
  values (p.tenant_id, p.id, (select coalesce(max(number), 0) + 1 from public.social_post_versions where post_id = p.id),
          p_captions, p_made_with, p_design, v_design_version, p_asset, auth.uid()) returning id into v_id;
  update public.social_posts set current_version_id = v_id, channels = v_channels, status = 'draft', failure = null where id = p.id;
  return v_id;
end $$;

/* A post counts once, the first time it is given a date or posted. Moving it later is free. */
create function app.count_post(p public.social_posts) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.reserve_usage(p.tenant_id, 'scheduled_posts', 1, 'post:' || p.id, 3600);
  if not (r ->> 'ok')::boolean then
    if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:scheduled_posts'; end if;
    raise exception 'FEATURE_LOCKED:scheduled_posts:%', r ->> 'reason' using errcode = '42501';
  end if;
  perform public.consume_usage((r ->> 'reservation_id')::uuid, null);
end $$;

create function app.set_post_time(p public.social_posts, p_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_at is not distinct from p.scheduled_at then return; end if;
  if p_at is not null then
    if p_at < now() - interval '5 minutes' or p_at > now() + interval '1 year' then raise exception 'INVALID_POST_TIME'; end if;
    perform app.count_post(p);
  end if;
  update public.social_posts set scheduled_at = p_at, scheduled_by = auth.uid(), reminded_at = null where id = p.id;
end $$;

-- ---------------------------------------------------------------- customer functions
/* p_captions null: AI writes them. Otherwise they are saved as they are. p_post null: a new post. */
create function public.request_post(p_tenant uuid, p_brand uuid, p_post uuid, p_title text, p_brief jsonb, p_channels text[], p_captions jsonb,
                                    p_design uuid, p_asset uuid, p_scheduled_at timestamptz, p_idempotency_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts; v_job uuid := gen_random_uuid(); v_existing uuid; r jsonb;
begin
  perform app.require_brand(p_tenant, 'social.edit', p_brand);
  if (select release_status from public.features where key = 'module.social') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if coalesce(cardinality(p_channels), 0) = 0 then raise exception 'CHANNEL_REQUIRED'; end if;
  if (select count(distinct c) from unnest(p_channels) c join public.social_channels s on s.key = c) <> cardinality(p_channels) then raise exception 'INVALID_POST'; end if;
  if jsonb_typeof(p_brief) is distinct from 'object' or octet_length(p_brief::text) > 12000
     or (p_captions is null and coalesce(length(trim(p_brief ->> 'message')), 0) not between 5 and 1000) then raise exception 'INVALID_POST_BRIEF'; end if;

  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  select id into v_existing from public.social_posts where tenant_id = p_tenant and brief ->> 'key' = p_idempotency_key;
  if found then return v_existing; end if;

  if p_post is null then
    insert into public.social_posts (tenant_id, brand_id, title, brief, channels, created_by)
      values (p_tenant, p_brand, p_title, p_brief || jsonb_build_object('key', p_idempotency_key), p_channels, auth.uid()) returning * into p;
  else
    p := app.edit_post(p_post);
    if p.tenant_id <> p_tenant or p.brand_id <> p_brand then raise exception 'NOT_FOUND'; end if;
    perform app.reopen_post(p);
    update public.social_posts set title = p_title, brief = p_brief || jsonb_build_object('key', p_idempotency_key) where id = p.id;
  end if;

  if p_captions is not null then
    perform app.add_post_version(p, p_captions, p_design, p_asset, '');
  else
    if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
    -- Checked now as well as at the end, so nobody waits for a post that cannot be saved.
    if p_design is not null and not exists (select 1 from public.designs where id = p_design and tenant_id = p_tenant and brand_id = p_brand and approved_version_id is not null) then
      raise exception 'POSTER_NOT_APPROVED'; end if;
    if p_asset is not null and not exists (select 1 from public.brand_assets where id = p_asset and tenant_id = p_tenant and brand_id = p_brand and kind = 'photo') then
      raise exception 'ASSET_NOT_FOUND'; end if;
    r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:ai_credits'; end if;
      raise exception 'FEATURE_LOCKED:ai_credits:%', r ->> 'reason' using errcode = '42501';
    end if;
    insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
      values (v_job, p_tenant, p_brand, 'post.write', p.id, jsonb_build_object('brief', p_brief, 'channels', p_channels, 'design', p_design, 'asset', p_asset),
              (r ->> 'reservation_id')::uuid, p_idempotency_key, auth.uid());
    update public.social_posts set status = 'generating', failure = null, channels = p_channels where id = p.id;
  end if;
  -- A new post may be given its date at once. An existing one keeps the date it has.
  if p_post is null then perform app.set_post_time(p, p_scheduled_at); end if;
  perform app.audit(p_tenant, case when p_captions is null then 'post.writing_requested' else 'post.created' end, 'post', p.id::text, jsonb_build_object('name', p_title));
  return p.id;
end $$;
create unique index social_posts_key_idx on public.social_posts (tenant_id, (brief ->> 'key'));

create function public.cancel_post(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_job uuid; p public.social_posts;
begin
  -- Job before post, the same order the worker uses.
  select id into v_job from public.ai_jobs where entity_id = p_post and status in ('queued','running') for update;
  p := app.edit_post(p_post);
  if v_job is null then raise exception 'NOT_CANCELLABLE'; end if;
  perform app.finish_job(v_job, 'cancelled', 'cancelled');
  perform app.audit(p.tenant_id, 'post.writing_cancelled', 'post', p.id::text, jsonb_build_object('name', p.title));
end $$;

create function public.save_post(p_post uuid, p_expected uuid, p_title text, p_captions jsonb, p_design uuid, p_asset uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts := app.edit_post(p_post);
begin
  if p.current_version_id is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  perform app.reopen_post(p);
  update public.social_posts set title = p_title where id = p.id;
  return app.add_post_version(p, p_captions, p_design, p_asset, '');
end $$;

create function public.schedule_post(p_post uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts := app.edit_post(p_post);
begin
  if p.status not in ('generating','draft','in_review','changes_requested','approved') then raise exception 'POST_CLOSED'; end if;
  perform app.set_post_time(p, p_at);
  perform app.audit(p.tenant_id, 'post.scheduled', 'post', p.id::text, jsonb_build_object('name', p.title, 'at', p_at));
end $$;

create function public.submit_post(p_post uuid, p_version uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts := app.edit_post(p_post); v public.social_post_versions; v_id uuid; c record;
begin
  if p.status not in ('draft','changes_requested') then raise exception 'POST_CLOSED'; end if;
  if p.current_version_id is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  select * into v from public.social_post_versions where id = p_version;
  for c in select s.*, e.value #>> '{}' as caption from jsonb_each(v.captions) e join public.social_channels s on s.key = e.key order by s.sort_order loop
    if c.needs_media and v.design_id is null and v.asset_id is null then raise exception 'MEDIA_REQUIRED:%', c.name; end if;
    if length(trim(c.caption)) = 0 and v.design_id is null and v.asset_id is null then raise exception 'CAPTION_REQUIRED:%', c.name; end if;
    if char_length(c.caption) > c.max_length then raise exception 'CAPTION_TOO_LONG:%', c.name; end if;
  end loop;
  insert into public.approvals (tenant_id, brand_id, entity_type, entity_id, version_id, title, note, requested_by)
  values (p.tenant_id, p.brand_id, 'post', p.id, p_version, p.title, coalesce(trim(p_note), ''), auth.uid()) returning id into v_id;
  update public.social_posts set status = 'in_review' where id = p.id;
  perform app.audit(p.tenant_id, 'post.submitted', 'post', p.id::text, jsonb_build_object('name', p.title, 'version', p_version));
  return v_id;
end $$;

create or replace function public.decide_approval(p_approval uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.approvals;
begin
  select * into a from public.approvals where id = p_approval;
  if not found or not app.is_member(a.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(a.tenant_id, 'approvals.decide', a.brand_id);
  -- The design or post first, then the approval: the same order as every edit.
  if a.entity_type = 'design' then perform 1 from public.designs where id = a.entity_id for update;
  else perform 1 from public.social_posts where id = a.entity_id for update; end if;
  select * into a from public.approvals where id = p_approval for update;
  if a.status <> 'pending' then raise exception 'ALREADY_DECIDED'; end if;
  if p_approve is null then raise exception 'INVALID_DECISION'; end if;
  if not p_approve and coalesce(length(trim(p_note)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;
  update public.approvals set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = coalesce(trim(p_note), '') where id = a.id;
  if a.entity_type = 'design' then
    update public.designs set status = case when p_approve then 'approved' else 'changes_requested' end,
      approved_version_id = case when p_approve then a.version_id else approved_version_id end where id = a.entity_id;
  else
    update public.social_posts set status = case when p_approve then 'approved' else 'changes_requested' end where id = a.entity_id;
    if p_approve then
      insert into public.social_deliveries (tenant_id, post_id, channel)
        select a.tenant_id, a.entity_id, k from public.social_post_versions v, jsonb_object_keys(v.captions) k where v.id = a.version_id;
    end if;
  end if;
  perform app.audit(a.tenant_id, a.entity_type || case when p_approve then '.approved' else '.changes_requested' end, a.entity_type, a.entity_id::text,
    jsonb_build_object('name', a.title, 'version', a.version_id, 'note', p_note));
end $$;

/* A person says what happened on one channel. 'pending' undoes a mistake. */
create function public.record_delivery(p_post uuid, p_channel text, p_status text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts;
begin
  select * into p from public.social_posts where id = p_post for update;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, 'social.publish', p.brand_id);
  if p.status not in ('approved','posted','skipped') then raise exception 'POST_NOT_APPROVED'; end if;
  if p_status is null or p_status not in ('pending','posted','skipped') then raise exception 'INVALID_POST'; end if;
  if p_status = 'posted' then perform app.count_post(p); end if;
  update public.social_deliveries set status = p_status, url = case when p_status = 'posted' then nullif(trim(p_url), '') end,
    settled_by = case when p_status <> 'pending' then auth.uid() end, settled_at = case when p_status <> 'pending' then now() end
    where post_id = p.id and channel = p_channel;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.social_posts set status = (select case when bool_or(status = 'pending') then 'approved' when bool_or(status = 'posted') then 'posted' else 'skipped' end
    from public.social_deliveries where post_id = p.id) where id = p.id;
  perform app.audit(p.tenant_id, 'post.' || case p_status when 'pending' then 'delivery_undone' else p_status end, 'post', p.id::text,
    jsonb_build_object('name', p.title, 'channel', p_channel, 'url', nullif(trim(p_url), '')));
end $$;

create function public.archive_post(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.social_posts := app.edit_post(p_post);
begin
  if p.status = 'generating' then raise exception 'POST_CLOSED'; end if;
  update public.approvals set status = 'withdrawn', decided_by = auth.uid(), decided_at = now()
    where entity_type = 'post' and entity_id = p.id and status = 'pending';
  update public.social_posts set status = 'archived' where id = p.id;
  perform app.audit(p.tenant_id, 'post.archived', 'post', p.id::text, jsonb_build_object('name', p.title));
end $$;

/* The full-size picture of an approved post. Drafts have previews only. */
create function public.export_post_picture(p_post uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.social_posts; r record;
begin
  select * into p from public.social_posts where id = p_post;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, 'social.view', p.brand_id);
  perform app.require_brand(p.tenant_id, 'creative.view', p.brand_id);
  if p.status not in ('approved','posted') then raise exception 'POST_NOT_APPROVED'; end if;
  select d.document, a.storage_path into r from public.social_post_versions v left join public.design_versions d on d.id = v.design_version_id
    left join public.brand_assets a on a.id = v.asset_id where v.id = p.current_version_id;
  if r.document is null and r.storage_path is null then raise exception 'NOT_FOUND'; end if;
  perform app.audit(p.tenant_id, 'post.picture_downloaded', 'post', p.id::text, jsonb_build_object('name', p.title));
  return jsonb_build_object('name', p.title, 'document', r.document, 'photo', r.storage_path);
end $$;

-- ---------------------------------------------------------------- server functions
create function public.complete_post_job(p_job uuid, p_token uuid, p_captions jsonb, p_made_with text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; p public.social_posts;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'post.write' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into p from public.social_posts where id = j.entity_id for update;
  perform app.add_post_version(p, p_captions, (j.input ->> 'design')::uuid, (j.input ->> 'asset')::uuid, p_made_with);
  -- No credit is used when no model wrote anything.
  perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end);
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'post.written', 'post', p.id::text, jsonb_build_object('name', p.title, 'job', j.id), 'ai_agent', j.created_by);
  return true;
end $$;

/* Emails whoever chose the date when an approved post is due. Run by the scheduler; safe to run twice at once. */
create function public.run_post_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select p.*, t.slug, pr.email from public.social_posts p
             join public.tenants t on t.id = p.tenant_id and t.status = 'active'
             join public.profiles pr on pr.id = p.scheduled_by
             join public.tenant_memberships m on m.tenant_id = p.tenant_id and m.user_id = p.scheduled_by and m.status = 'active'
           where p.status = 'approved' and p.reminded_at is null and p.scheduled_at <= now() and p.scheduled_at > now() - interval '1 day'
           order by p.scheduled_at limit 500 for update of p skip locked loop
    update public.social_posts set reminded_at = now() where id = r.id;
    if app.feature_access(r.tenant_id, 'module.social') then
      perform app.enqueue_email('post-due:' || r.id || ':' || extract(epoch from r.scheduled_at)::bigint, r.email, 'post_due',
        jsonb_build_object('title', r.title, 'slug', r.slug, 'post', r.id));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['social_channels','social_posts','social_post_versions','social_deliveries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('edit_post','reopen_post','add_post_version','count_post','set_post_time'))
       or (n.nspname = 'public' and p.proname in ('request_post','cancel_post','save_post','schedule_post','submit_post','record_delivery','archive_post','export_post_picture','complete_post_job','run_post_reminders')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.request_post(uuid, uuid, uuid, text, jsonb, text[], jsonb, uuid, uuid, timestamptz, text), public.cancel_post(uuid),
  public.save_post(uuid, uuid, text, jsonb, uuid, uuid), public.schedule_post(uuid, timestamptz), public.submit_post(uuid, uuid, text),
  public.record_delivery(uuid, text, text, text), public.archive_post(uuid), public.export_post_picture(uuid) to authenticated;

grant select on public.social_channels, public.social_posts, public.social_post_versions, public.social_deliveries to authenticated;
create policy social_channels_read on public.social_channels for select to authenticated using (true);
create policy social_posts_read on public.social_posts for select to authenticated using (app.can(tenant_id, 'social.view', brand_id) or app.has_support_access(tenant_id));
create policy social_post_versions_read on public.social_post_versions for select to authenticated using (exists (select 1 from public.social_posts p where p.id = post_id));
create policy social_deliveries_read on public.social_deliveries for select to authenticated using (exists (select 1 from public.social_posts p where p.id = post_id));
drop policy approvals_read on public.approvals;
create policy approvals_read on public.approvals for select to authenticated using (
  app.can(tenant_id, case entity_type when 'post' then 'social.view' else 'creative.view' end, brand_id) or app.has_support_access(tenant_id));

-- ---------------------------------------------------------------- catalogue
update public.features set release_status = 'beta', description = 'Write, plan and approve posts for every channel in one calendar. You post them yourself, with a reminder when each is due.' where key = 'module.social';
-- A quota is usable whenever its module is, so quotas are 'available'. The exception is social accounts: they cannot be connected yet,
-- so extra ones must not be sold even though the module itself is usable.
update public.features set release_status = 'available' where category = 'usage' and key <> 'social_accounts';
create function app.refuse_unreleased_addon() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.addon_id is not null and exists (select 1 from public.addons a join public.features f on f.key = a.feature_key
      where a.id = new.addon_id and f.release_status = 'in_development') then raise exception 'ADDON_NOT_RELEASED'; end if;
  return new;
end $$;
revoke execute on function app.refuse_unreleased_addon() from public, anon, authenticated;
create trigger orders_addon_released before insert on public.orders for each row execute function app.refuse_unreleased_addon();
