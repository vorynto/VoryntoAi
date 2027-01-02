-- A second sign-in step: a code from an authenticator app.
-- The database refuses every request from someone who has set one up and not yet passed it, whatever page or tool sends the request.

create function app.second_step_done() returns boolean language sql stable set search_path = '' as $$ select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' $$;
create function app.has_second_step(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors where user_id = p_user and status = 'verified') $$;

-- Runs before each request that reaches the database through the API.
create function public.second_step_gate() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not app.second_step_done() and app.has_second_step(auth.uid()) then
    raise exception 'SECOND_STEP_NEEDED' using errcode = '42501'; end if;
end $$;

-- Codes that get someone in when they have lost their phone. Only their fingerprints are kept.
create table public.recovery_codes (
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, code_hash)
);
alter table public.recovery_codes enable row level security;
revoke all on public.recovery_codes from anon, authenticated;
create function app.recovery_hash(p_user uuid, p_code text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_user::text || ':' || lower(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'UTF8')), 'hex') $$;

create function public.make_recovery_codes() returns text[] language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_raw text; v_codes text[] := '{}';
begin
  if v_user is null or not app.second_step_done() or not app.has_second_step(v_user) then raise exception 'SECOND_STEP_FIRST' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || ':recovery', 0));
  delete from public.recovery_codes where user_id = v_user;
  for i in 1..8 loop
    v_raw := encode(extensions.gen_random_bytes(6), 'hex');
    v_codes := v_codes || (substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4));
    insert into public.recovery_codes (user_id, code_hash) values (v_user, app.recovery_hash(v_user, v_raw));
  end loop;
  perform app.audit(null, 'account.recovery_codes_made', 'profile', v_user::text);
  return v_codes;
end $$;
-- Called by the website once the password has been checked. Each code works once.
create function public.use_recovery_code(p_user uuid, p_code text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.recovery_codes set used_at = now() where user_id = p_user and code_hash = app.recovery_hash(p_user, p_code) and used_at is null;
  if not found then return false; end if;
  perform app.audit(null, 'account.recovery_code_used', 'profile', p_user::text, '{}', 'user', p_user);
  return true;
end $$;
create function public.forget_recovery_codes() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or app.has_second_step(auth.uid()) then raise exception 'SECOND_STEP_FIRST' using errcode = '42501'; end if;
  delete from public.recovery_codes where user_id = auth.uid();
  perform app.audit(null, 'account.second_step_off', 'profile', auth.uid()::text);
end $$;

-- A company can ask everyone in it to use the second step, and Vorynto can ask its own staff.
alter table public.tenants add column require_second_step boolean not null default false;
insert into public.platform_settings (key, value, is_public) values ('security', '{"staff_second_step": false}', false);

create or replace function app.is_member(p_tenant uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_memberships m join public.tenants t on t.id = m.tenant_id
                 where m.tenant_id = p_tenant and m.user_id = (select auth.uid()) and m.status = 'active'
                   and (not t.require_second_step or app.second_step_done())) $$;
create function app.staff_ready() returns boolean language sql stable security definer set search_path = '' as $$
  select app.second_step_done() or not coalesce((select (value ->> 'staff_second_step')::boolean from public.platform_settings where key = 'security'), false) $$;
create or replace function app.platform_can(p_permission text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_staff s
    left join public.platform_role_permissions rp on rp.role = s.role and rp.permission = p_permission
    where s.user_id = (select auth.uid()) and (s.role = 'super_admin' or rp.permission is not null)) and app.staff_ready() $$;
create or replace function app.has_support_access(p_tenant uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_access_grants g
                 join public.platform_staff s on s.user_id = g.user_id
                 where g.tenant_id = p_tenant and g.user_id = (select auth.uid())
                   and g.revoked_at is null and g.expires_at > now()) and app.staff_ready() $$;

-- What is closed to this person until they set the second step up.
create function public.second_step_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'staff', exists (select 1 from public.platform_staff where user_id = auth.uid()) and not app.staff_ready(),
    'codes_left', (select count(*) from public.recovery_codes where user_id = auth.uid() and used_at is null),
    'workspaces', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'slug', t.slug) order by t.name) from public.tenant_memberships m join public.tenants t on t.id = m.tenant_id
                            where m.user_id = auth.uid() and m.status = 'active' and t.require_second_step and not app.second_step_done()), '[]')) $$;

-- Whoever turns the rule on must already use the second step, so nobody locks themselves out.
create function public.set_second_step_rule(p_tenant uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'settings.manage');
  if not app.second_step_done() then raise exception 'SECOND_STEP_FIRST' using errcode = '42501'; end if;
  update public.tenants set require_second_step = coalesce(p_on, false) where id = p_tenant;
  perform app.audit(p_tenant, 'tenant.second_step_rule', 'tenant', p_tenant::text, jsonb_build_object('on', coalesce(p_on, false)));
end $$;
do $do$
declare f text := 'public.admin_save_setting(text,jsonb)'; v text := replace(pg_get_functiondef(f::regprocedure), chr(13), ''); a text := '  select value into v_old from public.platform_settings';
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then raise exception 'unexpected %', f; end if;
  execute replace(v, a, $x$  if p_key = 'security' then
    if jsonb_typeof(p_value -> 'staff_second_step') is distinct from 'boolean' then raise exception 'INVALID_SETTING'; end if;
    if not app.second_step_done() then raise exception 'SECOND_STEP_FIRST' using errcode = '42501'; end if;
  end if;
$x$ || a);
end $do$;

revoke all on function app.second_step_done(), app.has_second_step(uuid), app.recovery_hash(uuid, text), app.staff_ready(), public.second_step_gate(), public.make_recovery_codes(), public.use_recovery_code(uuid, text),
  public.forget_recovery_codes(), public.second_step_state(), public.set_second_step_rule(uuid, boolean) from public, anon, authenticated;
grant execute on function public.second_step_gate() to anon, authenticated, service_role;
grant execute on function public.make_recovery_codes(), public.forget_recovery_codes(), public.second_step_state(), public.set_second_step_rule(uuid, boolean) to authenticated;
grant execute on function public.use_recovery_code(uuid, text) to service_role;

insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values
('protect-your-sign-in', 'account', 'Protect your sign-in', 'Add a second step, so a password alone can''t open your account.', 'With a second step, you type your password and then a 6-digit code from an app on your phone.

1. Install an authenticator app, such as Google Authenticator or Microsoft Authenticator.
2. Open the menu at the top right and choose Sign-in security.
3. Choose Set it up, scan the picture with the app, and type the code it shows.
4. Save the eight recovery codes somewhere safe. Each one works once if you lose your phone.

## Ask everyone in your workspace

Open Settings and turn on Everyone in this workspace needs it. You have to use the second step yourself first. People without it are asked to set it up the next time they open the workspace.

## If you lose your phone

On the code page, choose I don''t have my phone and type a recovery code. That turns the second step off, so you can set it up again.', true, 12)
on conflict (slug) do nothing;

alter role authenticator set pgrst.db_pre_request = 'public.second_step_gate';
notify pgrst, 'reload config';
