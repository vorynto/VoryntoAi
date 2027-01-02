-- Alerts on people's phones, and a warning when a running ad needs someone.

/* A phone with the app, signed in. It belongs to a person, not a company. */
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  address text not null unique check (address ~ '^[A-Za-z0-9_:-]{10,200}$'), -- Firebase's name for this copy of the app
  platform text not null check (platform in ('android','ios')),
  session_id uuid not null, -- alerts stop when this sign-in ends, however it ends
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index push_devices_person_idx on public.push_devices (user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;

create table public.push_messages (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null references public.push_devices (id) on delete cascade,
  notification_id bigint references public.notifications (id) on delete set null,
  event text not null,
  data jsonb not null default '{}',
  dedupe_key text not null,
  status text not null default 'waiting' check (status in ('waiting','sending','sent','failed','late')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  error text check (length(error) <= 200),
  created_at timestamptz not null default now(),
  unique (device_id, dedupe_key)
);
create index push_messages_due_idx on public.push_messages (next_attempt_at) where status in ('waiting','sending');
create index push_messages_tenant_idx on public.push_messages (tenant_id);
create index push_messages_person_idx on public.push_messages (user_id);
create index push_messages_notification_idx on public.push_messages (notification_id) where notification_id is not null;
create index push_messages_age_idx on public.push_messages (created_at);
alter table public.push_messages enable row level security;
revoke all on public.push_messages from anon, authenticated;
grant select, insert, update, delete on public.push_devices, public.push_messages to service_role;

alter table public.notification_settings add column push boolean not null default true;
alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check check (kind in ('lead','task','approval','post','billing','automation','support','chat','site','ad'));
alter table public.notification_settings drop constraint notification_settings_kind_check, add constraint notification_settings_kind_check check (kind in ('lead','task','approval','post','automation','support','chat','site','ad'));

create or replace function public.save_notification_settings(p_tenant uuid, p_settings jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  insert into public.notification_settings as s (tenant_id, user_id, kind, in_app, email, push)
    select p_tenant, auth.uid(), x.kind, coalesce(x.in_app, false), coalesce(x.email, false), coalesce(x.push, true) from jsonb_to_recordset(p_settings) x(kind text, in_app boolean, email boolean, push boolean)
    on conflict (tenant_id, user_id, kind) do update set in_app = excluded.in_app, email = excluded.email, push = excluded.push;
end $$;

create or replace function app.notify(p_tenant uuid, p_user uuid, p_kind text, p_event text, p_dedupe text, p_data jsonb, p_template text, p_lead uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.notification_settings; v_email text; v_name text; v_slug text; v_company text; v_notice bigint; v_new boolean := true;
begin
  select p.email, p.full_name, t.slug, t.name into v_email, v_name, v_slug, v_company from public.tenant_memberships m
    join public.profiles p on p.id = m.user_id join public.tenants t on t.id = m.tenant_id where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active';
  if not found then return; end if;
  select * into s from public.notification_settings where tenant_id = p_tenant and user_id = p_user and kind = p_kind;
  if coalesce(s.in_app, true) then
    insert into public.notifications (tenant_id, user_id, kind, event, data, lead_id, dedupe_key) values (p_tenant, p_user, p_kind, p_event, p_data, p_lead, p_dedupe) on conflict do nothing returning id into v_notice;
    v_new := v_notice is not null;
  end if;
  if v_new and coalesce(s.push, true) then
    insert into public.push_messages (tenant_id, user_id, device_id, notification_id, event, data, dedupe_key)
      select p_tenant, p_user, d.id, v_notice, p_event, p_data, p_dedupe from public.push_devices d where d.user_id = p_user on conflict do nothing;
  end if;
  if p_template is not null and coalesce(s.email, true) then
    perform app.enqueue_email(p_dedupe, v_email, p_template, jsonb_build_object('name', v_name, 'company', v_company, 'slug', v_slug) || p_data);
  end if;
end $$;

/* The app calls this each time it opens. A phone handed to someone else becomes theirs, and nothing meant for the last person arrives on it. */
create function public.register_device(p_address text, p_platform text) returns void language plpgsql security definer set search_path = '' as $$
declare v_session uuid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid; v_user uuid := (select auth.uid()); v_before uuid;
begin
  if v_user is null or v_session is null then raise exception 'FORBIDDEN:signed_out' using errcode = '42501'; end if;
  if p_address is null or p_address !~ '^[A-Za-z0-9_:-]{10,200}$' or p_platform is null or p_platform not in ('android','ios') then raise exception 'INVALID_DEVICE'; end if;
  select user_id into v_before from public.push_devices where address = p_address for update;
  if v_before <> v_user then delete from public.push_devices where address = p_address; end if;
  insert into public.push_devices (user_id, address, platform, session_id) values (v_user, p_address, p_platform, v_session)
    on conflict (address) do update set session_id = excluded.session_id, platform = excluded.platform, seen_at = now() where push_devices.user_id = excluded.user_id;
  delete from public.push_devices where user_id = v_user and id not in (select id from public.push_devices where user_id = v_user order by seen_at desc limit 10);
end $$;

/* The next alerts to send. Each is held for five minutes, so two senders never take the same one and a crash is tried again.
   An alert that waited half a day is no longer worth a buzz; it's still in the list on the website and in the app. */
create function public.claim_pushes(p_limit int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  delete from public.push_messages where id in (select id from public.push_messages where created_at < now() - interval '90 days' limit 5000);
  delete from public.push_devices d where d.id in (select x.id from public.push_devices x where x.seen_at < now() - interval '270 days' or not exists (select 1 from auth.sessions s where s.id = x.session_id and s.user_id = x.user_id) limit 1000);
  update public.push_messages set status = 'late', data = '{}' where status in ('waiting','sending') and created_at < now() - interval '12 hours';
  with due as (select id from public.push_messages where status in ('waiting','sending') and next_attempt_at <= now() order by id limit greatest(1, least(p_limit, 500)) for update skip locked),
  taken as (update public.push_messages m set status = 'sending', attempts = m.attempts + 1, next_attempt_at = now() + interval '5 minutes' from due where m.id = due.id returning m.*)
  select jsonb_agg(jsonb_build_object('id', m.id, 'address', d.address, 'platform', d.platform, 'event', m.event, 'data', m.data, 'notice', m.notification_id, 'company', t.name, 'slug', t.slug) order by m.id) into v
    from taken m join public.push_devices d on d.id = m.device_id join public.tenants t on t.id = m.tenant_id join auth.sessions s on s.id = d.session_id
    where exists (select 1 from public.tenant_memberships b where b.tenant_id = m.tenant_id and b.user_id = m.user_id and b.status = 'active') and (not t.require_second_step or s.aal = 'aal2');
  return coalesce(v, '[]');
end $$;
/* sent; gone: the app was removed from that phone; later: try again; refused: this one can't be sent. */
create function public.finish_push(p_id bigint, p_outcome text, p_error text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.push_messages;
begin
  select * into m from public.push_messages where id = p_id and status = 'sending' for update; if not found then return; end if;
  if p_outcome = 'gone' then delete from public.push_devices where id = m.device_id; return; end if;
  if p_outcome = 'later' and m.attempts < 5 then update public.push_messages set status = 'waiting', error = left(p_error, 200), next_attempt_at = now() + make_interval(mins => (2 ^ m.attempts)::int) where id = m.id; return; end if;
  update public.push_messages set status = case when p_outcome = 'sent' then 'sent' else 'failed' end, error = case when p_outcome = 'sent' then null else left(p_error, 200) end, data = '{}' where id = m.id;
end $$;

/* What an ad's numbers say, without asking who wants to know. ad_advice asks first. */
do $$
declare v text := replace(pg_get_functiondef('public.ad_advice(uuid)'::regprocedure), chr(13), ''); pairs text[] := array[
  ['FUNCTION public.ad_advice(', 'FUNCTION app.ad_seen('],
  ['if not found or not app.is_member(p.tenant_id) then raise exception ''NOT_FOUND''; end if;', 'if not found then raise exception ''NOT_FOUND''; end if;'],
  ['  perform app.require_brand(p.tenant_id, p.platform || ''.view'', p.brand_id);' || chr(10), '']];
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception 'ad_advice is not as expected: %', pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
revoke all on function app.ad_seen(uuid) from public, anon, authenticated;
create or replace function public.ad_advice(p_plan uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.ad_plans;
begin
  select * into p from public.ad_plans where id = p_plan;
  if not found or not app.is_member(p.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(p.tenant_id, p.platform || '.view', p.brand_id); return app.ad_seen(p_plan);
end $$;

/* The last day each running ad was looked at. */
create table public.ad_looks (
  plan_id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  day date not null,
  foreign key (tenant_id, plan_id) references public.ad_plans (tenant_id, id) on delete cascade
);
create index ad_looks_tenant_idx on public.ad_looks (tenant_id, plan_id);
alter table public.ad_looks enable row level security;
revoke all on public.ad_looks from anon, authenticated;
grant select, insert, update, delete on public.ad_looks to service_role;
/* Once a morning, looks at every running ad and tells the people who look after it about what's wrong. Each thing is told once for each ad. It changes no ad. */
create function public.run_ad_alerts(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = '' as $$
declare p public.ad_plans; a jsonb; n int := 0; v_now timestamp := p_now at time zone 'Asia/Kolkata';
begin
  if v_now::time < time '09:00' then return 0; end if;
  for p in select x.* from public.ad_plans x join public.tenants t on t.id = x.tenant_id and t.status = 'active' left join public.ad_looks l on l.plan_id = x.id
           where x.status = 'live' and (l.day is null or l.day < v_now::date) order by x.id limit 300 for update of x skip locked loop
    insert into public.ad_looks (plan_id, tenant_id, day) values (p.id, p.tenant_id, v_now::date) on conflict (plan_id) do update set day = excluded.day;
    if app.subscription_access(p.tenant_id) <> 'ok' or not app.feature_access(p.tenant_id, 'module.' || p.platform) then continue; end if;
    for a in select x from jsonb_array_elements(app.ad_seen(p.id) -> 'advice') x where x ->> 'code' in ('past_end','over_total','fast','nothing','dear','clicks_only','tired') loop
      perform app.notify(p.tenant_id, m.user_id, 'ad', 'ad_attention', 'ad:' || p.id || ':' || (a ->> 'code') || ':' || m.user_id, jsonb_build_object('plan', p.id, 'name', p.name, 'platform', p.platform, 'why', a ->> 'code'), 'ad_attention', null)
        from public.tenant_memberships m where m.tenant_id = p.tenant_id and m.status = 'active' and app.user_has_permission(m.user_id, p.tenant_id, p.platform || '.manage') and app.user_in_brand(p.tenant_id, m.user_id, p.brand_id);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

revoke all on function public.register_device(text, text) from public, anon;
grant execute on function public.register_device(text, text) to authenticated;
revoke all on function public.claim_pushes(int), public.finish_push(bigint, text, text), public.run_ad_alerts(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_pushes(int), public.finish_push(bigint, text, text), public.run_ad_alerts(timestamptz) to service_role;
