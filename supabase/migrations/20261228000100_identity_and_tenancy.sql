-- Identity, tenancy, RBAC and audit foundation.
-- Helper functions live in the unexposed "app" schema; only functions in "public" are reachable over the API.

create schema if not exists app;
grant usage on schema app to authenticated, anon, service_role;

-- Supabase grants broad default privileges on public. Start closed and grant explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

create function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create function app.deny_mutation() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'IMMUTABLE:%', tg_table_name using errcode = '42501'; end $$;

create function app.lock_tenant_id() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'TENANT_IMMUTABLE' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '' check (length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function app.touch_updated_at();

create function app.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_phone text := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');
begin
  if v_phone !~ '^\+?[0-9 ()-]{6,20}$' then v_phone := null; end if;
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, lower(coalesce(new.email, '')),
          left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), v_phone)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function app.handle_new_user();

create function app.handle_user_email_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.profiles set email = lower(new.email) where id = new.id; return new; end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function app.handle_user_email_change();

-- ---------------------------------------------------------------- platform staff
create table public.platform_role_permissions (
  role text not null check (role in ('super_admin','platform_admin','finance_admin','ai_infra_admin','content_admin','support_executive')),
  permission text not null,
  primary key (role, permission)
);
create table public.platform_staff (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null check (role in ('super_admin','platform_admin','finance_admin','ai_infra_admin','content_admin','support_executive')),
  created_at timestamptz not null default now()
);

create function app.platform_can(p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_staff s
    left join public.platform_role_permissions rp on rp.role = s.role and rp.permission = p_permission
    where s.user_id = (select auth.uid()) and (s.role = 'super_admin' or rp.permission is not null))
$$;

create function app.require_platform(p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.platform_can(p_permission) then
    raise exception 'FORBIDDEN:%', p_permission using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- features (needed by the permission catalogue)
create table public.features (
  key text primary key check (key ~ '^[a-z][a-z0-9_.]*$'),
  name text not null,
  description text not null default '',
  limit_type text not null check (limit_type in ('boolean','monthly','daily','lifetime','concurrent','storage')),
  unit text not null default '',
  category text not null check (category in ('module','workspace','usage','capability')),
  requires_feature text references public.features (key),
  -- Whether the thing being sold exists yet. Shown on the website and in the workspace.
  release_status text not null default 'in_development' check (release_status in ('available','beta','in_development')),
  sort_order int not null default 0
);

-- ---------------------------------------------------------------- tenants
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  status text not null default 'active' check (status in ('active','suspended','deactivated')),
  status_reason text,
  source text not null default 'self_service' check (source in ('self_service','super_admin')),
  business_category text,
  country text not null default 'IN' check (country ~ '^[A-Z]{2}$'),
  state text, city text, website text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  business_profile jsonb not null default '{}',
  onboarding_completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger tenants_touch before update on public.tenants for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- RBAC
create table public.permissions (
  key text primary key,
  module text not null,
  description text not null,
  feature_key text references public.features (key),
  sort_order int not null default 0
);
create table public.role_templates (
  key text primary key,
  name text not null,
  permissions text[] not null,
  sort_order int not null default 0
);
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  key text,
  name text not null check (length(trim(name)) between 2 and 60),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, name)
);
create table public.role_permissions (
  tenant_id uuid not null,
  role_id uuid not null,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_id, permission_key),
  foreign key (tenant_id, role_id) references public.roles (tenant_id, id) on delete cascade
);
create index role_permissions_tenant_idx on public.role_permissions (tenant_id);

create table public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid,
  is_owner boolean not null default false,
  all_brands boolean not null default true,
  status text not null default 'active' check (status in ('active','disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, user_id),
  foreign key (tenant_id, role_id) references public.roles (tenant_id, id)
);
create index tenant_memberships_user_idx on public.tenant_memberships (user_id) where status = 'active';
create trigger memberships_touch before update on public.tenant_memberships for each row execute function app.touch_updated_at();
create trigger memberships_lock_tenant before update on public.tenant_memberships for each row execute function app.lock_tenant_id();

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  website text,
  primary_color text check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  tone_of_voice text not null default '' check (length(tone_of_voice) <= 1000),
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create unique index brands_name_unique on public.brands (tenant_id, lower(name)) where status = 'active';
create trigger brands_touch before update on public.brands for each row execute function app.touch_updated_at();
create trigger brands_lock_tenant before update on public.brands for each row execute function app.lock_tenant_id();

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index projects_brand_idx on public.projects (tenant_id, brand_id);
create trigger projects_touch before update on public.projects for each row execute function app.touch_updated_at();
create trigger projects_lock_tenant before update on public.projects for each row execute function app.lock_tenant_id();

create table public.membership_brand_access (
  tenant_id uuid not null,
  membership_id uuid not null,
  brand_id uuid not null,
  primary key (membership_id, brand_id),
  foreign key (tenant_id, membership_id) references public.tenant_memberships (tenant_id, id) on delete cascade,
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index membership_brand_access_tenant_idx on public.membership_brand_access (tenant_id, brand_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role_id uuid,
  is_owner boolean not null default false,
  brand_ids uuid[],                      -- null = every brand
  token_hash text not null unique,       -- sha256; the raw token only ever exists in the email
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null default now() + interval '7 days',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, role_id) references public.roles (tenant_id, id)
);
create unique index invitations_one_pending on public.invitations (tenant_id, email) where status = 'pending';

create table public.onboarding_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  key text not null,
  title text not null,
  description text not null default '',
  href text not null,
  completed_at timestamptz,
  sort_order int not null default 0,
  unique (tenant_id, key)
);

-- ---------------------------------------------------------------- audit
create table public.audit_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid,                        -- deliberately no FK: the trail outlives the tenant
  actor_user_id uuid,
  actor_type text not null default 'user' check (actor_type in ('user','platform_staff','system','ai_agent','automation')),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_logs_tenant_idx on public.audit_logs (tenant_id, id desc);
create trigger audit_logs_immutable before update or delete on public.audit_logs for each row execute function app.deny_mutation();

create function app.audit(p_tenant uuid, p_action text, p_entity_type text, p_entity_id text,
                          p_metadata jsonb default '{}', p_actor_type text default null, p_actor uuid default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (tenant_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (p_tenant, coalesce(p_actor, auth.uid()),
          coalesce(p_actor_type, case when coalesce(p_actor, auth.uid()) is null then 'system' else 'user' end),
          p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'))
$$;

create function app.audit_row() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_changes jsonb := '{}';
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}') into v_changes
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
    where n.value is distinct from o.value and n.key <> 'updated_at';
    if v_changes = '{}' then return null; end if;
  end if;
  perform app.audit(r.tenant_id, tg_argv[0] || '.' || case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end,
                    tg_argv[0], r.id::text, case when tg_op = 'UPDATE' then v_changes else jsonb_build_object('name', r.name) end);
  return null;
end $$;
create trigger brands_audit after insert or update or delete on public.brands for each row execute function app.audit_row('brand');
create trigger projects_audit after insert or update or delete on public.projects for each row execute function app.audit_row('project');

-- ---------------------------------------------------------------- support access (time-limited, reasoned, audited)
create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (length(trim(reason)) >= 10),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index support_access_lookup on public.support_access_grants (user_id, tenant_id);

-- ---------------------------------------------------------------- settings, consent, leads, rate limits
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger platform_settings_touch before update on public.platform_settings for each row execute function app.touch_updated_at();

create table public.consent_records (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  document text not null check (document in ('terms','privacy','refund_policy','marketing')),
  version text not null,
  ip inet, user_agent text,
  accepted_at timestamptz not null default now()
);
create index consent_records_user_idx on public.consent_records (user_id);

create table public.website_leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('contact','demo','enterprise')),
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) <= 254),
  phone text, company text, message text not null default '' check (length(message) <= 4000),
  preferred_time text,
  status text not null default 'new' check (status in ('new','contacted','closed')),
  created_at timestamptz not null default now()
);

create table app.rate_limits (
  key text not null, window_start timestamptz not null, count int not null default 0,
  primary key (key, window_start)
);

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  recipient text not null,
  template text not null,
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_outbox_due on public.email_outbox (next_attempt_at) where status in ('pending','sending');

create function app.enqueue_email(p_dedupe text, p_to text, p_template text, p_payload jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (dedupe_key, recipient, template, payload)
  values (p_dedupe, p_to, p_template, p_payload) on conflict (dedupe_key) do nothing
$$;
