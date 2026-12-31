-- Videos made from scenes. The words, pictures and sounds are the customer's; the worker draws them and makes the file with ffmpeg.
-- Every finished file is kept as its own row, so an approval names the exact file that was watched.

create table public.videos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  shape text not null check (shape in ('tall','portrait','square','wide')),
  brief jsonb not null default '{}' check (jsonb_typeof(brief) = 'object' and octet_length(brief::text) <= 12000),
  document jsonb not null check (jsonb_typeof(document) = 'object' and octet_length(document::text) <= 60000),
  asset_ids uuid[] not null default '{}', -- every library file the video uses, so none is deleted from under it
  status text not null default 'draft' check (status in ('writing','draft','in_review','changes_requested','approved','archived')),
  revision uuid not null default gen_random_uuid(), -- changes with every edit; a finished file names the one it was made from
  approved_render_id uuid,
  counted boolean not null default false, -- the first finished file uses one of the plan's videos; later ones only use minutes
  made_with text not null default '',
  failure text,
  idempotency_key text not null check (length(idempotency_key) between 8 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, idempotency_key),
  foreign key (tenant_id, brand_id) references public.brands(tenant_id, id) on delete cascade
);
create index videos_list on public.videos (tenant_id, updated_at desc);
create index videos_brand on public.videos (tenant_id, brand_id);
create index videos_assets on public.videos using gin (asset_ids);
create index videos_created_by on public.videos (created_by) where created_by is not null;

create table public.video_renders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  brand_id uuid not null,
  video_id uuid not null,
  revision uuid not null,
  shape text not null,
  document jsonb not null,
  seconds numeric(6,2) not null check (seconds > 0),
  status text not null default 'making' check (status in ('making','ready','failed','cancelled','removed')),
  failure text,
  notes text[] not null default '{}',   -- things the maker should know, such as a voice recording that was cut short
  bytes bigint not null default 0 check (bytes >= 0),
  hash text,
  storage_path text not null generated always as (tenant_id::text || '/' || brand_id::text || '/' || id::text) stored,
  file_gone boolean not null default false, -- true once a file that is no longer wanted has left storage
  video_reservation_id uuid references public.usage_reservations(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (tenant_id, id),
  foreign key (tenant_id, video_id) references public.videos(tenant_id, id) on delete cascade
);
create index video_renders_video on public.video_renders (video_id, created_at desc);
create unique index video_renders_one_at_a_time on public.video_renders (video_id) where status = 'making';
create index video_renders_to_clear on public.video_renders (finished_at) where status in ('failed','cancelled','removed') and not file_gone;
create index video_renders_reservation on public.video_renders (video_reservation_id) where video_reservation_id is not null;
create index video_renders_created_by on public.video_renders (created_by) where created_by is not null;
alter table public.videos add constraint videos_approved_render_fkey foreign key (approved_render_id) references public.video_renders(id) on delete set null;
create index videos_approved_render on public.videos (approved_render_id) where approved_render_id is not null;

create trigger videos_touch before update on public.videos for each row execute function app.touch_updated_at();
create trigger videos_lock_tenant before update on public.videos for each row execute function app.lock_tenant_id();
create trigger video_renders_lock_tenant before update on public.video_renders for each row execute function app.lock_tenant_id();
alter table public.videos enable row level security;
alter table public.video_renders enable row level security;
revoke all on public.videos, public.video_renders from anon, authenticated;
grant select on public.videos, public.video_renders to authenticated;
create policy videos_read on public.videos for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.has_support_access(tenant_id));
create policy video_renders_read on public.video_renders for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.has_support_access(tenant_id));

-- People who make videos need their own pictures, clips and sounds in the library.
drop policy brand_assets_insert on public.brand_assets;
create policy brand_assets_insert on public.brand_assets for insert to authenticated with check (created_by = (select auth.uid()) and (
  app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'video.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id)));
drop policy brand_assets_delete on public.brand_assets;
create policy brand_assets_delete on public.brand_assets for delete to authenticated using (
  app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'video.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id));
drop policy brand_assets_read on public.brand_assets;
create policy brand_assets_read on public.brand_assets for select to authenticated using (
  app.can(tenant_id, 'creative.view', brand_id) or app.can(tenant_id, 'video.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));

alter table public.approvals drop constraint approvals_entity_type_check;
alter table public.approvals add constraint approvals_entity_type_check check (entity_type in ('design','post','meta_ad','google_ad','video'));
alter table public.ai_jobs drop constraint ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply','ads.write','video.write','video.render'));

-- ---------- storage ----------
/* Finished videos take up the same space as uploaded files. */
create function app.storage_mb(p_tenant uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select ceil(((select coalesce(sum(bytes), 0) from public.brand_assets where tenant_id = p_tenant) + (select coalesce(sum(bytes), 0) from public.video_renders where tenant_id = p_tenant and status = 'ready')) / 1048576.0)::bigint
$$;
create function app.sync_render_storage() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid := coalesce(new.tenant_id, old.tenant_id);
begin
  if not exists (select 1 from public.tenants where id = v_tenant) then return null; end if;
  insert into public.usage_counters (tenant_id, feature_key, period_start) values (v_tenant, 'storage_mb', 'epoch') on conflict do nothing;
  perform 1 from public.usage_counters where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch' for update;
  update public.usage_counters set consumed = app.storage_mb(v_tenant) where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch';
  return null;
end $$;
create trigger video_renders_storage after update of status, bytes or delete on public.video_renders for each row execute function app.sync_render_storage();

-- ---------- the video itself ----------
/* Shape and size always. With p_ready, everything needed to make the file as well. */
create function app.check_video(d jsonb, p_ready boolean) returns void language plpgsql immutable set search_path = '' as $$
declare s jsonb; k text; v_total numeric; n int := 0; uuids constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text) > 60000 or d -> 'v' is distinct from '1'::jsonb
     or exists (select 1 from jsonb_object_keys(d) x where x not in ('v','scenes','end','logo','join','subtitles','music','level','voice'))
     or jsonb_typeof(d -> 'scenes') is distinct from 'array' or jsonb_typeof(d -> 'logo') is distinct from 'boolean' or jsonb_typeof(d -> 'subtitles') is distinct from 'boolean'
     or coalesce(d ->> 'join', '') not in ('fade','slide','cut') or jsonb_typeof(d -> 'level') is distinct from 'number' then raise exception 'INVALID_VIDEO'; end if;
  if (d ->> 'level')::numeric not between 0 and 100 or jsonb_array_length(d -> 'scenes') not between 1 and 12 then raise exception 'INVALID_VIDEO'; end if;
  foreach k in array array['music','voice'] loop
    if jsonb_typeof(d -> k) is null or (jsonb_typeof(d -> k) <> 'null' and coalesce(d ->> k, '') !~ uuids) then raise exception 'INVALID_VIDEO'; end if;
  end loop;
  if jsonb_typeof(d -> 'end') is null or jsonb_typeof(d -> 'end') not in ('null','object') then raise exception 'INVALID_VIDEO'; end if;
  if jsonb_typeof(d -> 'end') = 'object' then
    if exists (select 1 from jsonb_each(d -> 'end') e where e.key not in ('cta','phone','website','place') or jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 120) then raise exception 'INVALID_VIDEO'; end if;
  end if;
  v_total := case when jsonb_typeof(d -> 'end') = 'object' then 4 else 0 end;
  for s in select jsonb_array_elements(d -> 'scenes') loop
    n := n + 1;
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) x where x not in ('id','media','start','sound','seconds','heading','text','say','look','move')) then raise exception 'INVALID_VIDEO'; end if;
    if coalesce(s ->> 'id', '') !~ '^[A-Za-z0-9_-]{1,40}$' or jsonb_typeof(s -> 'media') is null or (jsonb_typeof(s -> 'media') <> 'null' and coalesce(s ->> 'media', '') !~ uuids)
       or jsonb_typeof(s -> 'seconds') is distinct from 'number' or jsonb_typeof(s -> 'start') is distinct from 'number' or jsonb_typeof(s -> 'sound') is distinct from 'boolean'
       or jsonb_typeof(s -> 'heading') is distinct from 'string' or jsonb_typeof(s -> 'text') is distinct from 'string' or jsonb_typeof(s -> 'say') is distinct from 'string'
       or coalesce(s ->> 'look', '') not in ('lower','center','top') or coalesce(s ->> 'move', '') not in ('in','out','still') then raise exception 'INVALID_VIDEO'; end if;
    if (s ->> 'seconds')::numeric not between 2 and 15 or (s ->> 'start')::numeric not between 0 and 3600 or length(s ->> 'heading') > 80 or length(s ->> 'text') > 160 or length(s ->> 'say') > 160 then raise exception 'INVALID_VIDEO'; end if;
    v_total := v_total + (s ->> 'seconds')::numeric;
    if p_ready and jsonb_typeof(s -> 'media') = 'null' and trim(s ->> 'heading') = '' and trim(s ->> 'text') = '' then raise exception 'VIDEO_EMPTY_SCENE:%', n; end if;
  end loop;
  if p_ready and v_total > 60 then raise exception 'VIDEO_TOO_LONG'; end if;
end $$;
create function app.video_seconds(d jsonb) returns numeric language sql immutable set search_path = '' as $$
  select coalesce(sum((s ->> 'seconds')::numeric), 0) + case when jsonb_typeof(d -> 'end') = 'object' then 4 else 0 end from jsonb_array_elements(d -> 'scenes') s
$$;
create function app.video_assets(d jsonb) returns uuid[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x::uuid), '{}') from (select s ->> 'media' x from jsonb_array_elements(d -> 'scenes') s union all select d ->> 'music' union all select d ->> 'voice') a where x is not null
$$;
/* Every file must be this brand's own, finished uploading, and the right sort of thing for its place. */
create function app.check_video_assets(p_tenant uuid, p_brand uuid, d jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from jsonb_array_elements(d -> 'scenes') s where s ->> 'media' is not null and not exists (select 1 from public.brand_assets a where a.id = (s ->> 'media')::uuid and a.tenant_id = p_tenant and a.brand_id = p_brand and a.status = 'ready' and a.kind in ('photo','video')))
     or exists (select 1 from (values (d ->> 'music'), (d ->> 'voice')) m(x) where x is not null and not exists (select 1 from public.brand_assets a where a.id = x::uuid and a.tenant_id = p_tenant and a.brand_id = p_brand and a.status = 'ready' and a.kind = 'audio')) then raise exception 'INVALID_VIDEO_FILE'; end if;
end $$;

create function app.edit_video(p_video uuid) returns public.videos language plpgsql security definer set search_path = '' as $$
declare v public.videos;
begin
  select * into v from public.videos where id = p_video for update;
  if not found or not app.is_member(v.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(v.tenant_id, 'video.edit', v.brand_id);
  return v;
end $$;
create function app.withdraw_video_approval(p_video uuid) returns void language sql security definer set search_path = '' as $$
  update public.approvals set status = 'withdrawn', decided_by = auth.uid(), decided_at = now() where entity_type = 'video' and entity_id = p_video and status = 'pending'
$$;

/* Makes a video, or changes one. Any change takes it back to draft. With p_write, AI writes the script again from the brief. */
create function public.save_video(p_tenant uuid, p_video uuid, p_expected uuid, p_brand uuid, p_name text, p_shape text, p_brief jsonb, p_document jsonb, p_write boolean, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.videos; v_job uuid := gen_random_uuid(); v_existing uuid; r jsonb;
begin
  perform app.require_brand(p_tenant, 'video.edit', p_brand);
  if (select release_status from public.features where key = 'module.video_studio') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if coalesce(length(trim(p_name)), 0) not between 1 and 120 or p_shape is null or p_shape not in ('tall','portrait','square','wide') or jsonb_typeof(p_brief) is distinct from 'object' or octet_length(p_brief::text) > 12000 then raise exception 'INVALID_VIDEO'; end if;
  if p_write and coalesce(length(trim(p_brief ->> 'about')), 0) not between 5 and 1000 then raise exception 'INVALID_VIDEO_BRIEF'; end if;
  perform app.check_video(p_document, false); perform app.check_video_assets(p_tenant, p_brand, p_document);

  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  if p_video is null then
    select id into v_existing from public.videos where tenant_id = p_tenant and idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
    if (select count(*) from public.videos where tenant_id = p_tenant) >= 2000 then raise exception 'TOO_MANY_VIDEOS'; end if;
    insert into public.videos (tenant_id, brand_id, name, shape, brief, document, asset_ids, idempotency_key, created_by)
      values (p_tenant, p_brand, trim(p_name), p_shape, p_brief, p_document, app.video_assets(p_document), p_idempotency_key, auth.uid()) returning * into v;
  else
    v := app.edit_video(p_video);
    if v.tenant_id <> p_tenant or v.brand_id <> p_brand then raise exception 'NOT_FOUND'; end if;
    if v.status in ('writing','archived') then raise exception 'VIDEO_CLOSED'; end if;
    if v.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
    perform app.withdraw_video_approval(v.id);
    update public.videos set name = trim(p_name), shape = p_shape, brief = p_brief, document = p_document, asset_ids = app.video_assets(p_document), status = 'draft', revision = gen_random_uuid(), approved_render_id = null, failure = null where id = v.id;
  end if;

  if p_write then
    if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
    r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:ai_credits'; end if;
      raise exception 'FEATURE_LOCKED:ai_credits:%', r ->> 'reason' using errcode = '42501';
    end if;
    insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
      values (v_job, p_tenant, p_brand, 'video.write', v.id, jsonb_build_object('brief', p_brief), (r ->> 'reservation_id')::uuid, v_job::text, auth.uid());
    update public.videos set status = 'writing' where id = v.id;
  end if;
  perform app.audit(p_tenant, case when p_video is null then 'video.created' else 'video.changed' end, 'video', v.id::text, jsonb_build_object('name', trim(p_name)));
  return v.id;
end $$;

/* The worker's script. With no model, the video keeps the words it already has. */
create function public.complete_video_script(p_job uuid, p_token uuid, p_document jsonb, p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; v public.videos;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'video.write' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into v from public.videos where id = j.entity_id for update;
  if p_made_with <> 'rules' then
    perform app.check_video(p_document, false);
    -- A picture deleted while the script was being written leaves its scene without one.
    p_document := jsonb_set(p_document, '{scenes}', (select jsonb_agg(case when s ->> 'media' is null or exists (select 1 from public.brand_assets a where a.id = (s ->> 'media')::uuid and a.tenant_id = v.tenant_id and a.brand_id = v.brand_id and a.status = 'ready' and a.kind in ('photo','video')) then s else jsonb_set(s, '{media}', 'null') end order by o)
      from jsonb_array_elements(p_document -> 'scenes') with ordinality x(s, o)));
    perform app.check_video_assets(v.tenant_id, v.brand_id, p_document);
  end if;
  update public.videos set document = case when p_made_with = 'rules' then document else p_document end, asset_ids = case when p_made_with = 'rules' then asset_ids else app.video_assets(p_document) end,
    made_with = p_made_with, status = 'draft', failure = null, revision = gen_random_uuid() where id = v.id;
  perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end);
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'video.written', 'video', v.id::text, jsonb_build_object('name', v.name, 'job', j.id), 'ai_agent', j.created_by);
  return true;
end $$;

-- ---------- making the file ----------
create function public.make_video(p_video uuid, p_revision uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.videos; r jsonb; r2 jsonb; v_render uuid := gen_random_uuid(); v_seconds numeric; e record;
begin
  select * into v from public.videos where id = p_video;
  if not found or not app.is_member(v.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v.tenant_id::text || ':ai_jobs', 0));
  v := app.edit_video(p_video);
  if v.status not in ('draft','changes_requested') then raise exception 'VIDEO_CLOSED'; end if;
  if v.revision is distinct from p_revision then raise exception 'EDIT_CONFLICT'; end if;
  if exists (select 1 from public.video_renders where video_id = v.id and (status = 'making' or (status = 'ready' and revision = v.revision))) then raise exception 'VIDEO_ALREADY_MADE'; end if;
  perform app.check_video(v.document, true); perform app.check_video_assets(v.tenant_id, v.brand_id, v.document);
  if (select count(*) from public.ai_jobs where tenant_id = v.tenant_id and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
  select * into e from app.resolve_entitlements(v.tenant_id) x where x.feature_key = 'storage_mb';
  if not coalesce(e.has_access, false) then raise exception 'FEATURE_LOCKED:storage_mb:%', coalesce(e.state, 'not_included') using errcode = '42501'; end if;
  if not e.is_unlimited and app.storage_mb(v.tenant_id) >= e.limit_value then raise exception 'LIMIT_REACHED:storage_mb'; end if;
  v_seconds := app.video_seconds(v.document);
  r := public.reserve_usage(v.tenant_id, 'video_render_minutes', ceil(v_seconds / 60)::bigint, 'job:' || v_render, 86400);
  if not (r ->> 'ok')::boolean then
    if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:video_render_minutes'; end if;
    raise exception 'FEATURE_LOCKED:video_render_minutes:%', r ->> 'reason' using errcode = '42501';
  end if;
  if not v.counted then
    r2 := public.reserve_usage(v.tenant_id, 'video_generations', 1, 'video:' || v_render, 86400);
    if not (r2 ->> 'ok')::boolean then
      if r2 ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:video_generations'; end if;
      raise exception 'FEATURE_LOCKED:video_generations:%', r2 ->> 'reason' using errcode = '42501';
    end if;
  end if;
  insert into public.video_renders (id, tenant_id, brand_id, video_id, revision, shape, document, seconds, video_reservation_id, created_by)
    values (v_render, v.tenant_id, v.brand_id, v.id, v.revision, v.shape, v.document, v_seconds, (r2 ->> 'reservation_id')::uuid, auth.uid());
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
    values (v_render, v.tenant_id, v.brand_id, 'video.render', v_render, jsonb_build_object('shape', v.shape, 'document', v.document), (r ->> 'reservation_id')::uuid, v_render::text, auth.uid());
  perform app.audit(v.tenant_id, 'video.making', 'video', v.id::text, jsonb_build_object('name', v.name, 'seconds', v_seconds));
  return v_render;
end $$;

/* The file is already in storage. Older files of this video make way for it, except one that was approved. */
create function public.complete_video_render(p_job uuid, p_token uuid, p_bytes bigint, p_hash text, p_seconds numeric, p_notes text[]) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; n public.video_renders; v public.videos;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'video.render' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into n from public.video_renders where id = j.entity_id;
  select * into v from public.videos where id = n.video_id for update;
  update public.video_renders set status = 'removed', finished_at = now() where video_id = v.id and status = 'ready' and id is distinct from v.approved_render_id;
  update public.video_renders set status = 'ready', bytes = p_bytes, hash = p_hash, seconds = p_seconds, notes = coalesce(p_notes, '{}'), failure = null, finished_at = now() where id = n.id;
  perform public.consume_usage(j.reservation_id, null);
  if n.video_reservation_id is not null then perform public.consume_usage(n.video_reservation_id, case when v.counted then 0 end); end if;
  update public.videos set counted = true where id = v.id;
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'video.made', 'video', v.id::text, jsonb_build_object('name', v.name, 'seconds', p_seconds, 'bytes', p_bytes, 'render', n.id), 'system', j.created_by);
  return true;
end $$;

/* Stops the writing or the making, whichever is going on. */
create function public.cancel_video_work(p_video uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_job uuid; v public.videos;
begin
  select id into v_job from public.ai_jobs where status in ('queued','running') and (entity_id = p_video or entity_id in (select id from public.video_renders where video_id = p_video and status = 'making')) and kind in ('video.write','video.render') for update; -- job first, as the worker does
  v := app.edit_video(p_video);
  if v_job is null then raise exception 'NOT_CANCELLABLE'; end if;
  perform app.finish_job(v_job, 'cancelled', 'cancelled');
  perform app.audit(v.tenant_id, 'video.work_cancelled', 'video', v.id::text, jsonb_build_object('name', v.name));
end $$;

create function public.submit_video(p_video uuid, p_render uuid, p_note text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.videos := app.edit_video(p_video); v_id uuid;
begin
  if v.status not in ('draft','changes_requested') then raise exception 'VIDEO_CLOSED'; end if;
  if not exists (select 1 from public.video_renders where id = p_render and video_id = v.id and status = 'ready' and revision = v.revision) then raise exception 'VIDEO_NOT_MADE'; end if;
  insert into public.approvals (tenant_id, brand_id, entity_type, entity_id, version_id, title, note, requested_by)
    values (v.tenant_id, v.brand_id, 'video', v.id, p_render, v.name, coalesce(trim(p_note), ''), auth.uid()) returning id into v_id;
  update public.videos set status = 'in_review' where id = v.id;
  perform app.audit(v.tenant_id, 'video.submitted', 'video', v.id::text, jsonb_build_object('name', v.name, 'render', p_render));
  return v_id;
end $$;

/* Hands over the approved file only, and records it. */
create function public.export_video(p_video uuid, p_what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.videos; n public.video_renders;
begin
  select * into v from public.videos where id = p_video;
  if not found or not app.is_member(v.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(v.tenant_id, 'creative.view', v.brand_id);
  if p_what is null or p_what not in ('video','subtitles') then raise exception 'INVALID_FILE_TYPE'; end if;
  select * into n from public.video_renders where id = v.approved_render_id and status = 'ready';
  if not found or v.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  perform app.audit(v.tenant_id, 'video.exported', 'video', v.id::text, jsonb_build_object('name', v.name, 'what', p_what, 'render', n.id));
  return jsonb_build_object('name', v.name, 'path', n.storage_path, 'document', n.document);
end $$;

create function public.archive_video(p_video uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v public.videos := app.edit_video(p_video);
begin
  if v.status in ('writing','archived') or exists (select 1 from public.video_renders where video_id = v.id and status = 'making') then raise exception 'VIDEO_CLOSED'; end if;
  perform app.withdraw_video_approval(v.id);
  update public.videos set status = 'archived', approved_render_id = null where id = v.id;
  -- An archived video gives its space back. Its scenes stay, so a copy can be made again.
  update public.video_renders set status = 'removed', finished_at = now() where video_id = v.id and status = 'ready';
  perform app.audit(v.tenant_id, 'video.archived', 'video', v.id::text, jsonb_build_object('name', v.name));
end $$;

revoke all on function app.storage_mb(uuid), app.sync_render_storage(), app.check_video(jsonb, boolean), app.video_seconds(jsonb), app.video_assets(jsonb), app.check_video_assets(uuid, uuid, jsonb), app.edit_video(uuid), app.withdraw_video_approval(uuid) from public, anon, authenticated;
revoke all on function public.save_video(uuid, uuid, uuid, uuid, text, text, jsonb, jsonb, boolean, text), public.complete_video_script(uuid, uuid, jsonb, text), public.make_video(uuid, uuid), public.complete_video_render(uuid, uuid, bigint, text, numeric, text[]),
  public.cancel_video_work(uuid), public.submit_video(uuid, uuid, text), public.export_video(uuid, text), public.archive_video(uuid) from public, anon, authenticated;
grant execute on function public.save_video(uuid, uuid, uuid, uuid, text, text, jsonb, jsonb, boolean, text), public.make_video(uuid, uuid), public.cancel_video_work(uuid), public.submit_video(uuid, uuid, text), public.export_video(uuid, text), public.archive_video(uuid) to authenticated;
grant execute on function public.complete_video_script(uuid, uuid, jsonb, text), public.complete_video_render(uuid, uuid, bigint, text, numeric, text[]) to service_role;

update public.features set release_status = 'beta', description = 'Turn a few lines into a short video with your pictures, clips, music and voice recording. Approve it, then download it.' where key = 'module.video_studio';

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('make-a-video', 'guides', 'Make a short video', 'Write the scenes, add pictures and sound, get it approved, and download it.', 12, 'You need AI Video Studio in your plan. A video can be up to 60 seconds long.

1. Add your pictures, clips, music or voice recording to the Media library first.
2. Open AI Video Studio and choose New video. Say what it’s about and pick the pictures.
3. Choose Write the script with AI, which uses one AI credit, or start from your own words for free.
4. Change the scenes until you’re happy, then choose Make the video. It usually takes a few minutes.
5. Watch it, send it for approval, and download it once it’s approved.

## What it uses from your plan

The first time a video is made, it uses one of your videos for the month. Every time it’s made, it uses rendering minutes, rounded up to the next whole minute. Changing scenes and looking at the preview is free. If making it fails or you cancel, nothing is used.

## Sound

- Choose music from your library. It repeats if it’s short, and gets quieter while the voice speaks.
- Record the voice yourself, for example on your phone, and add the recording to your library. We don’t make a computer voice.
- Only use music you have the right to use. Instagram and YouTube can mute or remove videos that break this rule.

## Subtitles

Type what is said in each scene and switch subtitles on. They aren’t written from your recording automatically. You can also download them as a file for YouTube.', true);

-- ---------- shared functions that now know about videos ----------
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
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - case when kind = 'whatsapp.reply' then interval '10 minutes' else interval '12 hours' end for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- Website checks take minutes and videos take most of a machine. One of each per worker at a time, so posters and captions never wait behind them.
  select coalesce(array_agg(x.kind), '{}') into v_busy from (select kind from public.ai_jobs where kind in ('site.check','video.render') and status = 'running' group by kind
    having count(*) >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'))) x;
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and kind <> all (v_busy) order by (kind = 'whatsapp.reply') desc, run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'ads.write' then 'module.' || (j.input ->> 'platform') when 'video.write' then 'module.video_studio' when 'video.render' then 'module.video_studio' else 'module.poster_design' end);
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
  elsif a.entity_type = 'video' then perform 1 from public.videos where id = a.entity_id for update;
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
  elsif a.entity_type = 'video' then
    update public.videos set status = case when p_approve then 'approved' else 'changes_requested' end, approved_render_id = case when p_approve then a.version_id end where id = a.entity_id;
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

CREATE OR REPLACE FUNCTION app.sync_storage_usage()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_tenant uuid := coalesce(new.tenant_id, old.tenant_id); e record; v_mb bigint;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.tenants where id = v_tenant) then return null; end if;
  insert into public.usage_counters (tenant_id, feature_key, period_start) values (v_tenant, 'storage_mb', 'epoch') on conflict do nothing;
  perform 1 from public.usage_counters where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch' for update;
  v_mb := app.storage_mb(v_tenant);
  if tg_op = 'INSERT' then
    select * into e from app.resolve_entitlements(v_tenant) r where r.feature_key = 'storage_mb';
    if not coalesce(e.has_access, false) then
      raise exception 'FEATURE_LOCKED:storage_mb:%', coalesce(e.state, 'not_included') using errcode = '42501'; end if;
    if not e.is_unlimited and v_mb > e.limit_value then raise exception 'LIMIT_REACHED:storage_mb'; end if;
  end if;
  update public.usage_counters set consumed = v_mb where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch';
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION app.protect_used_asset()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from public.brands where id = old.brand_id)
     and (exists (select 1 from public.design_versions where asset_ids @> array[old.id])
       or exists (select 1 from public.videos where asset_ids @> array[old.id])
       or exists (select 1 from public.social_post_versions where asset_id = old.id)
       or exists (select 1 from public.landing_pages where asset_ids @> array[old.id])
       or exists (select 1 from public.landing_page_versions where asset_ids @> array[old.id])) then raise exception 'ASSET_IN_USE'; end if;
  return old;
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
  return query (select 'video'::text, t.id, t.name, ''::text from public.videos t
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

CREATE OR REPLACE FUNCTION app.require_media(p_tenant uuid, p_brand uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (app.can(p_tenant, 'creative.edit', p_brand) or app.can(p_tenant, 'video.edit', p_brand) or app.can(p_tenant, 'brands.edit', p_brand) or app.can(p_tenant, 'landing_pages.manage', p_brand)) then perform app.require_brand(p_tenant, 'creative.edit', p_brand); end if;
end $function$
;
