-- AI poster studio: brand assets, designs, versions, approvals, and the job queue every later AI module shares.

-- ---------------------------------------------------------------- AI providers and tenant consent
create table public.ai_providers (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  kind text not null check (kind in ('anthropic','openai_compatible')),
  -- External providers receive the brief and brand details, so they also need the company's consent.
  is_external boolean not null,
  is_enabled boolean not null default false,
  model text not null default '' check (length(model) <= 200),
  priority int not null default 100,                     -- lowest first
  input_price_micros bigint not null default 0 check (input_price_micros >= 0),   -- USD micros per million tokens
  output_price_micros bigint not null default 0 check (output_price_micros >= 0),
  daily_budget_micros bigint check (daily_budget_micros > 0),                     -- null = no cap
  updated_at timestamptz not null default now(),
  check (not is_enabled or length(trim(model)) > 0)
);
create trigger ai_providers_touch before update on public.ai_providers for each row execute function app.touch_updated_at();
insert into public.ai_providers (key, name, kind, is_external, priority) values
  ('local',     'Self-hosted model (Ollama, vLLM or llama.cpp)', 'openai_compatible', false, 10),
  ('anthropic', 'Anthropic Claude',                              'anthropic',         true,  20),
  ('openai',    'OpenAI',                                        'openai_compatible', true,  30);

create table public.tenant_ai_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  allow_external boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- One row per running worker, so the interface can say when nothing is processing jobs.
create table public.ai_workers (
  name text primary key,
  configured_providers text[] not null default '{}',
  last_seen_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- brand assets
create table public.brand_assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  kind text not null check (kind in ('logo','photo')),
  name text not null check (length(trim(name)) between 1 and 160),
  mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
  bytes bigint not null check (bytes between 1 and 10485760),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  -- Generated, so a row can never point at another company's file.
  storage_path text not null generated always as (tenant_id::text || '/' || brand_id::text || '/' || id::text) stored,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index brand_assets_brand_idx on public.brand_assets (tenant_id, brand_id, kind, created_at desc);

create function app.sync_storage_usage() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid := coalesce(new.tenant_id, old.tenant_id); e record; v_mb bigint;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.tenants where id = v_tenant) then return null; end if;
  insert into public.usage_counters (tenant_id, feature_key, period_start) values (v_tenant, 'storage_mb', 'epoch') on conflict do nothing;
  perform 1 from public.usage_counters where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch' for update;
  select ceil(coalesce(sum(bytes), 0) / 1048576.0) into v_mb from public.brand_assets where tenant_id = v_tenant;
  if tg_op = 'INSERT' then
    select * into e from app.resolve_entitlements(v_tenant) r where r.feature_key = 'storage_mb';
    if not coalesce(e.has_access, false) then
      raise exception 'FEATURE_LOCKED:storage_mb:%', coalesce(e.state, 'not_included') using errcode = '42501'; end if;
    if not e.is_unlimited and v_mb > e.limit_value then raise exception 'LIMIT_REACHED:storage_mb'; end if;
  end if;
  update public.usage_counters set consumed = v_mb where tenant_id = v_tenant and feature_key = 'storage_mb' and period_start = 'epoch';
  return null;
end $$;
create trigger brand_assets_storage after insert or delete on public.brand_assets for each row execute function app.sync_storage_usage();
create trigger brand_assets_audit after insert or delete on public.brand_assets for each row execute function app.audit_row('brand_asset');

-- Private bucket with no policies: only the server reads and writes it, after checking the brand_assets row.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', false, 10485760, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------- designs
create table public.designs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 160),
  brief jsonb not null,
  format text not null check (format ~ '^[a-z0-9_]{2,40}$'),
  status text not null default 'generating' check (status in ('generating','draft','in_review','approved','changes_requested','failed','cancelled','archived')),
  failure text,                          -- error code of the last generation, null when it worked
  current_version_id uuid,
  approved_version_id uuid,              -- stays exportable while a newer draft is being edited
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index designs_brand_idx on public.designs (tenant_id, brand_id, created_at desc);
create trigger designs_touch before update on public.designs for each row execute function app.touch_updated_at();
create trigger designs_lock_tenant before update on public.designs for each row execute function app.lock_tenant_id();

create table public.design_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  design_id uuid not null,
  number int not null,
  batch_id uuid,                         -- the job that produced it; null for a person's edit
  name text not null default '',
  made_with text not null default '',    -- 'rules', or the provider key that wrote the words
  document jsonb not null,
  asset_ids uuid[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (design_id, number),
  unique (design_id, id),
  foreign key (tenant_id, design_id) references public.designs (tenant_id, id) on delete cascade
);
create index design_versions_assets_idx on public.design_versions using gin (asset_ids);
create index design_versions_tenant_idx on public.design_versions (tenant_id, design_id);
alter table public.designs
  add foreign key (id, current_version_id) references public.design_versions (design_id, id) deferrable initially deferred,
  add foreign key (id, approved_version_id) references public.design_versions (design_id, id) deferrable initially deferred;
-- An approval refers to exact content, so content never changes underneath it.
create trigger design_versions_immutable before update on public.design_versions for each row execute function app.deny_mutation();

create function app.protect_used_asset() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.brands where id = old.brand_id)
     and exists (select 1 from public.design_versions where asset_ids @> array[old.id]) then raise exception 'ASSET_IN_USE'; end if;
  return old;
end $$;
create trigger brand_assets_in_use before delete on public.brand_assets for each row execute function app.protect_used_asset();

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  entity_type text not null check (entity_type in ('design')),
  entity_id uuid not null,
  version_id uuid not null,
  title text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  note text not null default '' check (length(note) <= 1000),
  requested_by uuid references public.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  decision_note text not null default '' check (length(decision_note) <= 1000),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create unique index approvals_one_pending on public.approvals (entity_type, entity_id) where status = 'pending';
create index approvals_inbox_idx on public.approvals (tenant_id, status, requested_at desc);

-- ---------------------------------------------------------------- jobs and run log
create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid,
  kind text not null check (kind in ('poster.generate')),
  entity_id uuid not null,
  input jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','cancelled')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  run_after timestamptz not null default now(),
  locked_by text,
  lock_token uuid,
  locked_until timestamptz,
  reservation_id uuid,
  idempotency_key text not null check (length(idempotency_key) between 8 and 100),
  error text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (tenant_id, idempotency_key)
);
create index ai_jobs_queue_idx on public.ai_jobs (run_after, created_at) where status in ('queued','running');
create index ai_jobs_entity_idx on public.ai_jobs (entity_id, created_at desc);

create table public.ai_runs (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  job_id uuid references public.ai_jobs (id) on delete set null,
  agent text not null,
  task text not null,
  provider text not null,
  model text not null default '',
  status text not null check (status in ('succeeded','failed','rejected')),
  error text,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cost_micros bigint not null default 0,
  latency_ms int not null default 0,
  created_at timestamptz not null default now()
);
create index ai_runs_tenant_idx on public.ai_runs (tenant_id, created_at desc);
create index ai_runs_provider_idx on public.ai_runs (provider, created_at desc);

-- ---------------------------------------------------------------- helpers
create function app.require_brand(p_tenant uuid, p_permission text, p_brand uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := app.decide(p_tenant, p_permission, p_brand);
begin
  if not (d ->> 'allowed')::boolean then raise exception 'FORBIDDEN:%', d ->> 'reason' using errcode = '42501'; end if;
end $$;

/* Shape and ownership only. The renderer validates every field again before drawing. */
create function app.document_assets(p_tenant uuid, p_brand uuid, p_document jsonb) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare v uuid[];
begin
  if jsonb_typeof(p_document) is distinct from 'object' or jsonb_typeof(p_document -> 'layers') is distinct from 'array'
     or octet_length(p_document::text) > 150000 or jsonb_array_length(p_document -> 'layers') not between 1 and 60 then raise exception 'INVALID_DOCUMENT'; end if;
  begin
    select coalesce(array_agg(distinct (l ->> 'assetId')::uuid), '{}') into v
      from jsonb_array_elements(p_document -> 'layers') l where l ->> 'assetId' is not null;
  exception when invalid_text_representation then raise exception 'INVALID_DOCUMENT'; end;
  if (select count(*) from public.brand_assets where tenant_id = p_tenant and brand_id = p_brand and id = any (v)) <> cardinality(v) then
    raise exception 'ASSET_NOT_FOUND'; end if;
  return v;
end $$;

create function app.add_design_version(d public.designs, p_document jsonb, p_name text, p_made_with text, p_batch uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.design_versions (tenant_id, design_id, number, batch_id, name, made_with, document, asset_ids, created_by)
  values (d.tenant_id, d.id, (select coalesce(max(number), 0) + 1 from public.design_versions where design_id = d.id), p_batch,
          left(p_name, 80), p_made_with, p_document, app.document_assets(d.tenant_id, d.brand_id, p_document), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create function app.withdraw_approval(p_design uuid) returns void language sql security definer set search_path = '' as $$
  update public.approvals set status = 'withdrawn', decided_by = auth.uid(), decided_at = now()
  where entity_type = 'design' and entity_id = p_design and status = 'pending'
$$;

/* Locks the design and checks the caller may edit it. */
create function app.edit_design(p_design uuid) returns public.designs language plpgsql security definer set search_path = '' as $$
declare d public.designs;
begin
  select * into d from public.designs where id = p_design for update;
  if not found or not app.is_member(d.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(d.tenant_id, 'creative.edit', d.brand_id);
  return d;
end $$;

-- ---------------------------------------------------------------- customer functions
create function public.request_poster(p_tenant uuid, p_brand uuid, p_design uuid, p_name text, p_brief jsonb, p_format text, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare d public.designs; v_job uuid := gen_random_uuid(); v_existing uuid; r jsonb;
begin
  perform app.require_brand(p_tenant, 'creative.edit', p_brand);
  if (select release_status from public.features where key = 'module.poster_design') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if jsonb_typeof(p_brief) is distinct from 'object' or octet_length(p_brief::text) > 12000
     or coalesce(length(trim(p_brief ->> 'message')), 0) not between 5 and 600 then raise exception 'INVALID_BRIEF'; end if;
  if coalesce(p_brief ->> 'photoId', '') <> '' and not exists (select 1 from public.brand_assets
      where tenant_id = p_tenant and brand_id = p_brand and kind = 'photo' and id::text = p_brief ->> 'photoId') then raise exception 'ASSET_NOT_FOUND'; end if;

  -- Serialises double clicks and the queue cap for this company.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  select entity_id into v_existing from public.ai_jobs where tenant_id = p_tenant and idempotency_key = p_idempotency_key;
  if found then return v_existing; end if;
  if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;

  if p_design is null then
    insert into public.designs (tenant_id, brand_id, name, brief, format, created_by) values (p_tenant, p_brand, p_name, p_brief, p_format, auth.uid()) returning * into d;
  else
    d := app.edit_design(p_design);
    if d.tenant_id <> p_tenant or d.brand_id <> p_brand then raise exception 'NOT_FOUND'; end if;
    if d.status in ('generating','archived') then raise exception 'DESIGN_BUSY'; end if;
    perform app.withdraw_approval(d.id);
    update public.designs set name = p_name, brief = p_brief, format = p_format, status = 'generating', failure = null where id = d.id;
  end if;

  r := public.reserve_usage(p_tenant, 'poster_generations', 1, 'job:' || v_job, 86400);
  if not (r ->> 'ok')::boolean then
    if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:poster_generations'; end if;
    raise exception 'FEATURE_LOCKED:poster_generations:%', r ->> 'reason' using errcode = '42501';
  end if;
  insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
  values (v_job, p_tenant, p_brand, 'poster.generate', d.id, jsonb_build_object('brief', p_brief, 'format', p_format), (r ->> 'reservation_id')::uuid, p_idempotency_key, auth.uid());
  perform app.audit(p_tenant, 'design.generation_requested', 'design', d.id::text, jsonb_build_object('name', p_name, 'job', v_job));
  return d.id;
end $$;

create function app.finish_job(p_job uuid, p_status text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  update public.ai_jobs set status = p_status, error = p_error, finished_at = now(), lock_token = null, locked_until = null
    where id = p_job and status in ('queued','running') returning * into j;
  if not found then return; end if;
  if p_status <> 'succeeded' then
    perform public.release_usage(j.reservation_id);
    update public.designs set failure = p_error,
      status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
      where id = j.entity_id and status = 'generating';
  end if;
end $$;

create function public.cancel_poster(p_design uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_job uuid;
begin
  -- Job before design, the same order the worker uses.
  select id into v_job from public.ai_jobs where entity_id = p_design and status in ('queued','running') for update;
  perform app.edit_design(p_design);
  if v_job is null then raise exception 'NOT_CANCELLABLE'; end if;
  perform app.finish_job(v_job, 'cancelled', 'cancelled');
  perform app.audit((select tenant_id from public.designs where id = p_design), 'design.generation_cancelled', 'design', p_design::text);
end $$;

create function public.save_design_version(p_design uuid, p_expected uuid, p_document jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.designs := app.edit_design(p_design); v_id uuid;
begin
  if d.status in ('generating','archived','failed','cancelled') then raise exception 'DESIGN_BUSY'; end if;
  if d.current_version_id is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  if (select count(*) from public.design_versions where design_id = d.id) >= 200 then raise exception 'TOO_MANY_VERSIONS'; end if;
  v_id := app.add_design_version(d, p_document, 'Edited', '', null);
  perform app.withdraw_approval(d.id);
  update public.designs set current_version_id = v_id, status = 'draft' where id = d.id;
  return v_id;
end $$;

create function public.choose_design_version(p_design uuid, p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.designs := app.edit_design(p_design);
begin
  if d.status in ('generating','archived') then raise exception 'DESIGN_BUSY'; end if;
  if not exists (select 1 from public.design_versions where design_id = d.id and id = p_version) then raise exception 'NOT_FOUND'; end if;
  if d.current_version_id = p_version then return; end if;
  perform app.withdraw_approval(d.id);
  update public.designs set current_version_id = p_version, status = case when approved_version_id = p_version then 'approved' else 'draft' end where id = d.id;
end $$;

create function public.submit_design(p_design uuid, p_version uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.designs := app.edit_design(p_design); v_id uuid;
begin
  if d.status not in ('draft','changes_requested') then raise exception 'DESIGN_BUSY'; end if;
  -- The reviewer sees exactly what the sender saw.
  if d.current_version_id is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  insert into public.approvals (tenant_id, brand_id, entity_type, entity_id, version_id, title, note, requested_by)
  values (d.tenant_id, d.brand_id, 'design', d.id, p_version, d.name, coalesce(trim(p_note), ''), auth.uid()) returning id into v_id;
  update public.designs set status = 'in_review' where id = d.id;
  perform app.audit(d.tenant_id, 'design.submitted', 'design', d.id::text, jsonb_build_object('name', d.name, 'version', p_version));
  return v_id;
end $$;

create function public.decide_approval(p_approval uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.approvals; d public.designs;
begin
  select * into a from public.approvals where id = p_approval;
  if not found or not app.is_member(a.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(a.tenant_id, 'approvals.decide', a.brand_id);
  -- Design first, then approval: the same order as every edit.
  select * into d from public.designs where id = a.entity_id for update;
  select * into a from public.approvals where id = p_approval for update;
  if a.status <> 'pending' then raise exception 'ALREADY_DECIDED'; end if;
  if p_approve is null then raise exception 'INVALID_DECISION'; end if;
  if not p_approve and coalesce(length(trim(p_note)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;
  update public.approvals set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = coalesce(trim(p_note), '') where id = a.id;
  update public.designs set status = case when p_approve then 'approved' else 'changes_requested' end,
    approved_version_id = case when p_approve then a.version_id else approved_version_id end where id = d.id;
  perform app.audit(a.tenant_id, case when p_approve then 'design.approved' else 'design.changes_requested' end, 'design', d.id::text,
    jsonb_build_object('name', d.name, 'version', a.version_id, 'note', p_note));
end $$;

create function public.archive_design(p_design uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.designs := app.edit_design(p_design);
begin
  if d.status = 'generating' then raise exception 'DESIGN_BUSY'; end if;
  perform app.withdraw_approval(d.id);
  update public.designs set status = 'archived' where id = d.id;
  perform app.audit(d.tenant_id, 'design.archived', 'design', d.id::text, jsonb_build_object('name', d.name));
end $$;

/* The only way to get a full-size file: it hands back the approved content and nothing else. */
create function public.export_design(p_design uuid, p_file_type text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.designs;
begin
  select * into d from public.designs where id = p_design;
  if not found or not app.is_member(d.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(d.tenant_id, 'creative.view', d.brand_id);
  if p_file_type not in ('png','jpeg','webp','svg','pdf') then raise exception 'INVALID_FILE_TYPE'; end if;
  if d.approved_version_id is null or d.status = 'archived' then raise exception 'NOT_APPROVED'; end if;
  perform app.audit(d.tenant_id, 'design.exported', 'design', d.id::text, jsonb_build_object('name', d.name, 'file_type', p_file_type, 'version', d.approved_version_id));
  return (select jsonb_build_object('name', d.name, 'document', v.document) from public.design_versions v where v.id = d.approved_version_id);
end $$;

create function public.set_ai_settings(p_tenant uuid, p_allow_external boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'settings.manage');
  insert into public.tenant_ai_settings (tenant_id, allow_external, updated_by) values (p_tenant, p_allow_external, auth.uid())
    on conflict (tenant_id) do update set allow_external = excluded.allow_external, updated_by = excluded.updated_by, updated_at = now();
  perform app.audit(p_tenant, 'ai_settings.updated', 'tenant', p_tenant::text, jsonb_build_object('allow_external', p_allow_external));
end $$;

/* Providers this company may use right now, cheapest route first. */
create function app.usable_providers(p_tenant uuid) returns setof public.ai_providers
language sql stable security definer set search_path = '' as $$
  select p.* from public.ai_providers p
  where p.is_enabled
    and (not p.is_external or coalesce((select allow_external from public.tenant_ai_settings where tenant_id = p_tenant), false))
    and (p.daily_budget_micros is null or p.daily_budget_micros > coalesce((
      select sum(r.cost_micros) from public.ai_runs r where r.provider = p.key and r.created_at >= date_trunc('day', now())), 0))
  order by p.priority, p.key
$$;

create function public.get_ai_status(p_tenant uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'worker_online', exists (select 1 from public.ai_workers where last_seen_at > now() - interval '2 minutes'),
    'allow_external', coalesce((select allow_external from public.tenant_ai_settings where tenant_id = p_tenant), false),
    'external_offered', exists (select 1 from public.ai_providers where is_enabled and is_external),
    'ai_ready', exists (select 1 from app.usable_providers(p_tenant) p join public.ai_workers w on p.key = any (w.configured_providers) and w.last_seen_at > now() - interval '2 minutes'));
end $$;

-- ---------------------------------------------------------------- worker functions (service role only)
create function public.ai_worker_heartbeat(p_worker text, p_configured text[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.ai_workers (name, configured_providers) values (p_worker, p_configured)
    on conflict (name) do update set configured_providers = excluded.configured_providers, last_seen_at = now();
  delete from public.ai_workers where last_seen_at < now() - interval '1 day';
$$;

create function public.claim_ai_job(p_worker text, p_lease_seconds int) returns jsonb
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
    exit when app.feature_access(j.tenant_id, 'module.poster_design');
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
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p));
end $$;

create function public.complete_poster_job(p_job uuid, p_token uuid, p_versions jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; d public.designs; v jsonb; v_id uuid; v_first uuid;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  -- Cancelled, or taken over by another worker after the lease ran out.
  if not found or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  if jsonb_typeof(p_versions) is distinct from 'array' or jsonb_array_length(p_versions) not between 1 and 6 then raise exception 'INVALID_DOCUMENT'; end if;
  select * into d from public.designs where id = j.entity_id for update;
  for v in select * from jsonb_array_elements(p_versions) loop
    v_id := app.add_design_version(d, v -> 'document', v ->> 'name', v ->> 'made_with', j.id);
    v_first := coalesce(v_first, v_id);
  end loop;
  update public.designs set current_version_id = v_first, status = 'draft', failure = null where id = d.id;
  perform public.consume_usage(j.reservation_id, null);
  perform app.finish_job(j.id, 'succeeded', null);
  perform app.audit(j.tenant_id, 'design.generated', 'design', d.id::text, jsonb_build_object('name', d.name, 'job', j.id, 'options', jsonb_array_length(p_versions)), 'ai_agent', j.created_by);
  return true;
end $$;

create function public.fail_ai_job(p_job uuid, p_token uuid, p_error text, p_retry boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.status <> 'running' or j.lock_token is distinct from p_token then return 'stale'; end if;
  if p_retry and j.attempts < j.max_attempts then
    update public.ai_jobs set status = 'queued', error = left(p_error, 200), lock_token = null, locked_until = null,
      run_after = now() + make_interval(secs => 5 * (3 ^ j.attempts)::int) where id = j.id;
    return 'retrying';
  end if;
  perform app.finish_job(j.id, 'failed', left(p_error, 200));
  return 'failed';
end $$;

create function public.record_ai_run(p_tenant uuid, p_job uuid, p_agent text, p_task text, p_provider text, p_model text, p_status text, p_error text,
                                     p_input_tokens bigint, p_output_tokens bigint, p_latency_ms int) returns void
language sql security definer set search_path = '' as $$
  insert into public.ai_runs (tenant_id, job_id, agent, task, provider, model, status, error, input_tokens, output_tokens, latency_ms, cost_micros)
  select p_tenant, p_job, p_agent, p_task, p_provider, p_model, p_status, left(p_error, 300), p_input_tokens, p_output_tokens, p_latency_ms,
    coalesce((select ceil((p_input_tokens::numeric * input_price_micros + p_output_tokens::numeric * output_price_micros) / 1000000)
              from public.ai_providers where key = p_provider), 0)
$$;

-- ---------------------------------------------------------------- administration
insert into public.platform_role_permissions (role, permission) values ('platform_admin','ai.manage'), ('ai_infra_admin','ai.manage');

create function public.admin_save_ai_provider(p_key text, p_enabled boolean, p_model text, p_priority int, p_input_price_micros bigint,
                                              p_output_price_micros bigint, p_daily_budget_micros bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('ai.manage');
  if p_enabled and length(trim(p_model)) = 0 then raise exception 'MODEL_REQUIRED'; end if;
  update public.ai_providers set is_enabled = p_enabled, model = trim(p_model), priority = p_priority, input_price_micros = p_input_price_micros,
    output_price_micros = p_output_price_micros, daily_budget_micros = p_daily_budget_micros where key = p_key;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(null, 'ai_provider.updated', 'ai_provider', p_key, jsonb_build_object('enabled', p_enabled, 'model', p_model, 'daily_budget_micros', p_daily_budget_micros), 'platform_staff');
end $$;

create function public.admin_ai_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('ai.manage');
  return jsonb_build_object(
    'providers', (select jsonb_agg(to_jsonb(p) || jsonb_build_object(
        'connected', exists (select 1 from public.ai_workers w where p.key = any (w.configured_providers) and w.last_seen_at > now() - interval '2 minutes')) order by p.priority) from public.ai_providers p),
    'workers', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'last_seen_at', last_seen_at)), '[]') from public.ai_workers where last_seen_at > now() - interval '2 minutes'),
    'queue', (select jsonb_build_object('queued', count(*) filter (where status = 'queued'), 'running', count(*) filter (where status = 'running'),
        'failed_today', count(*) filter (where status = 'failed' and finished_at > now() - interval '1 day')) from public.ai_jobs),
    'usage', (select coalesce(jsonb_agg(u), '[]') from (
        select provider, count(*) runs, count(*) filter (where status <> 'succeeded') problems, sum(input_tokens) input_tokens, sum(output_tokens) output_tokens,
          sum(cost_micros) cost_micros, round(avg(latency_ms)) avg_latency_ms
        from public.ai_runs where created_at > now() - interval '30 days' group by provider order by provider) u));
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['ai_providers','tenant_ai_settings','ai_workers','brand_assets','designs','design_versions','approvals','ai_jobs','ai_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('sync_storage_usage','protect_used_asset','require_brand','document_assets','add_design_version','withdraw_approval','edit_design','finish_job','usable_providers'))
       or (n.nspname = 'public' and p.proname in ('request_poster','cancel_poster','save_design_version','choose_design_version','submit_design','decide_approval','archive_design','export_design',
             'set_ai_settings','get_ai_status','ai_worker_heartbeat','claim_ai_job','complete_poster_job','fail_ai_job','record_ai_run','admin_save_ai_provider','admin_ai_overview')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.request_poster(uuid, uuid, uuid, text, jsonb, text, text), public.cancel_poster(uuid), public.save_design_version(uuid, uuid, jsonb),
  public.choose_design_version(uuid, uuid), public.submit_design(uuid, uuid, text), public.decide_approval(uuid, boolean, text), public.archive_design(uuid),
  public.export_design(uuid, text), public.set_ai_settings(uuid, boolean), public.get_ai_status(uuid),
  public.admin_save_ai_provider(text, boolean, text, int, bigint, bigint, bigint), public.admin_ai_overview() to authenticated;

grant select on public.designs, public.design_versions, public.approvals to authenticated;
grant select, delete on public.brand_assets to authenticated;
grant insert (id, tenant_id, brand_id, kind, name, mime, bytes, width, height) on public.brand_assets to authenticated;

create policy brand_assets_read on public.brand_assets for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.has_support_access(tenant_id));
create policy brand_assets_insert on public.brand_assets for insert to authenticated with check (created_by = (select auth.uid()) and (app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id)));
create policy brand_assets_delete on public.brand_assets for delete to authenticated using (app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id));
create policy designs_read on public.designs for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.has_support_access(tenant_id));
create policy design_versions_read on public.design_versions for select to authenticated using (exists (select 1 from public.designs d where d.id = design_id));
create policy approvals_read on public.approvals for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.has_support_access(tenant_id));

-- Customers can use it now, so the workspace opens it and its add-on can be sold. It stays marked as beta.
update public.features set release_status = 'beta' where key = 'module.poster_design';
