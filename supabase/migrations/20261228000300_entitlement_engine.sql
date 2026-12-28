-- The entitlement engine: the single answer to "may this happen?" for every client and worker.

create function app.months(p_interval text) returns int language sql immutable set search_path = '' as $$
  select case p_interval when 'monthly' then 1 when 'quarterly' then 3 when 'annual' then 12 end
$$;
create function app.setting(p_key text, p_field text) returns text language sql stable security definer set search_path = '' as $$
  select value ->> p_field from public.platform_settings where key = p_key
$$;

-- ---------------------------------------------------------------- membership & permission
create function app.is_member(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_memberships
                 where tenant_id = p_tenant and user_id = (select auth.uid()) and status = 'active')
$$;
create function app.has_support_access(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_access_grants g
                 join public.platform_staff s on s.user_id = g.user_id
                 where g.tenant_id = p_tenant and g.user_id = (select auth.uid())
                   and g.revoked_at is null and g.expires_at > now())
$$;
create function app.user_has_permission(p_user uuid, p_tenant uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active'
      and (m.is_owner or exists (select 1 from public.role_permissions rp
                                 where rp.role_id = m.role_id and rp.permission_key = p_permission)))
$$;
create function app.has_permission(p_tenant uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.user_has_permission((select auth.uid()), p_tenant, p_permission)
$$;
create function app.can_access_brand(p_tenant uuid, p_brand uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = p_tenant and m.user_id = (select auth.uid()) and m.status = 'active'
      and (m.is_owner or m.all_brands or exists (
        select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = p_brand)))
$$;

-- ---------------------------------------------------------------- subscription state
-- Time is checked here as well as by the lifecycle job, so a stalled job never extends access.
create function app.subscription_access(p_tenant uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when s.status = 'trialing' then case when s.trial_ends_at > now() then 'ok' else 'expired' end
      when s.status in ('active','past_due','grace_period') then
        case when now() < s.current_period_end then 'ok'
             when s.cancel_at_period_end then 'expired'
             when now() < coalesce(s.grace_ends_at, s.current_period_end
                    + make_interval(days => coalesce(app.setting('billing','grace_days')::int, 7))) then 'ok'
             else 'suspended' end
      when s.status in ('suspended','paused','pending') then 'suspended'
      else 'expired' end
    from public.subscriptions s where s.tenant_id = p_tenant), 'none')
$$;

create function app.resource_count(p_tenant uuid, p_feature text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case p_feature
    when 'users' then (select count(*) from public.tenant_memberships where tenant_id = p_tenant and status = 'active')
                    + (select count(*) from public.invitations where tenant_id = p_tenant and status = 'pending' and expires_at > now())
    when 'brands' then (select count(*) from public.brands where tenant_id = p_tenant and status = 'active')
    when 'projects' then (select count(*) from public.projects where tenant_id = p_tenant and status = 'active')
    else 0 end
$$;

-- Start of the quota window. Monthly windows are anchored to the billing period so annual customers still reset monthly.
create function app.usage_period_start(p_tenant uuid, p_limit_type text) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare v_anchor timestamptz; v_n int;
begin
  if p_limit_type = 'daily' then
    return date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  elsif p_limit_type <> 'monthly' then
    return 'epoch'::timestamptz;
  end if;
  select current_period_start into v_anchor from public.subscriptions where tenant_id = p_tenant;
  if v_anchor is null or v_anchor > now() then return coalesce(v_anchor, date_trunc('month', now())); end if;
  v_n := extract(year from age(now(), v_anchor))::int * 12 + extract(month from age(now(), v_anchor))::int;
  while v_anchor + make_interval(months => v_n + 1) <= now() loop v_n := v_n + 1; end loop;
  while v_n > 0 and v_anchor + make_interval(months => v_n) > now() loop v_n := v_n - 1; end loop;
  return v_anchor + make_interval(months => v_n);
end $$;

create function app.resolve_entitlements(p_tenant uuid)
returns table (feature_key text, name text, description text, category text, limit_type text, unit text,
               release_status text, requires_feature text, state text, has_access boolean, can_consume boolean,
               is_unlimited boolean, limit_value bigint, consumed bigint, reserved bigint, remaining bigint,
               period_start timestamptz, resets_at timestamptz, sort_order int)
language sql stable security definer set search_path = '' as $$
  with sub as materialized (select * from public.subscriptions where tenant_id = p_tenant),
  ctx as materialized (
    select (select status from public.tenants where id = p_tenant) as tenant_status,
           app.subscription_access(p_tenant) as access,
           app.usage_period_start(p_tenant, 'monthly') as month_start,
           app.usage_period_start(p_tenant, 'daily') as day_start),
  addon as (
    select a.feature_key, sum(sa.quantity * a.units)::bigint as units
    from public.subscription_addons sa join public.addons a on a.id = sa.addon_id
    where sa.tenant_id = p_tenant and (sa.expires_at is null or sa.expires_at > now())
    group by 1),
  grants as materialized (
    select f.*,
      case when o.feature_key is not null then o.is_enabled
           else coalesce(pe.feature_key is not null and (f.limit_type = 'boolean' or pe.is_unlimited or pe.limit_value > 0), false)
                or coalesce(ad.units, 0) > 0 end as granted,
      case when o.feature_key is not null then o.is_unlimited else coalesce(pe.is_unlimited, false) end as unlimited,
      case when o.feature_key is not null then coalesce(o.limit_value, 0)
           else coalesce(pe.limit_value, 0) end + coalesce(ad.units, 0) as lim
    from public.features f
    left join sub on true
    left join public.plan_entitlements pe on pe.plan_version_id = sub.plan_version_id and pe.feature_key = f.key
    left join addon ad on ad.feature_key = f.key
    left join public.entitlement_overrides o on o.tenant_id = p_tenant and o.feature_key = f.key
      and (o.expires_at is null or o.expires_at > now())),
  used as (
    select g.*, (p.key is null or p.granted) as parent_ok, w.pstart,
      case when g.limit_type = 'concurrent' then app.resource_count(p_tenant, g.key) else coalesce(c.consumed, 0) end as consumed,
      case when g.limit_type = 'concurrent' then 0 else coalesce(c.reserved, 0) end as reserved
    from grants g cross join ctx
    left join grants p on p.key = g.requires_feature
    cross join lateral (select case g.limit_type when 'monthly' then ctx.month_start when 'daily' then ctx.day_start
                               else 'epoch'::timestamptz end as pstart) w
    left join public.usage_counters c on c.tenant_id = p_tenant and c.feature_key = g.key and c.period_start = w.pstart),
  st as (
    select u.*, case
      when ctx.tenant_status is distinct from 'active' or ctx.access = 'suspended' then 'suspended'
      when ctx.access <> 'ok' then 'subscription_expired'
      when not (u.granted and u.parent_ok) then case
        when u.parent_ok and exists (select 1 from public.addons a where a.feature_key = u.key and a.status = 'active') then 'addon_required'
        when exists (select 1 from public.plans pl join public.plan_entitlements e on e.plan_version_id = pl.current_version_id
                     where pl.status = 'active' and pl.visibility = 'public' and e.feature_key = u.key) then 'upgrade_required'
        else 'not_included' end
      when u.limit_type <> 'boolean' and not u.unlimited and u.consumed + u.reserved >= u.lim then 'limit_reached'
      when (select status from sub) = 'trialing' then 'trial'
      else 'included' end as state
    from used u cross join ctx)
  select st.key, st.name, st.description, st.category, st.limit_type, st.unit, st.release_status, st.requires_feature, st.state,
    st.state in ('included','trial','limit_reached'),
    st.state in ('included','trial'),
    st.unlimited and st.granted,
    case when st.limit_type = 'boolean' or st.unlimited then null when st.granted then st.lim else 0 end,
    st.consumed, st.reserved,
    case when st.limit_type = 'boolean' or st.unlimited then null
         when st.granted then greatest(st.lim - st.consumed - st.reserved, 0) else 0 end,
    st.pstart,
    case st.limit_type when 'monthly' then st.pstart + interval '1 month' when 'daily' then st.pstart + interval '1 day' end,
    st.sort_order
  from st order by st.sort_order, st.key
$$;

create function app.feature_access(p_tenant uuid, p_feature text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select has_access from app.resolve_entitlements(p_tenant) where feature_key = p_feature), false)
$$;

-- ---------------------------------------------------------------- final authorization decision
create function app.decide(p_tenant uuid, p_permission text, p_brand uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_feature text; v_state text; v_status text;
begin
  if (select auth.uid()) is null then return '{"allowed":false,"reason":"unauthenticated"}'; end if;
  if not app.is_member(p_tenant) then return '{"allowed":false,"reason":"not_a_member"}'; end if;
  select feature_key into v_feature from public.permissions where key = p_permission;
  if not found then return '{"allowed":false,"reason":"unknown_permission"}'; end if;
  if not app.has_permission(p_tenant, p_permission) then return '{"allowed":false,"reason":"no_permission"}'; end if;
  if p_brand is not null and not app.can_access_brand(p_tenant, p_brand) then
    return '{"allowed":false,"reason":"no_brand_access"}';
  end if;
  -- Reading existing data and paying the bill stay possible while suspended; everything else stops.
  if p_permission like '%.view' or p_permission like 'billing.%' then
    return '{"allowed":true,"reason":"ok"}';
  end if;
  select status into v_status from public.tenants where id = p_tenant;
  if v_status <> 'active' then return '{"allowed":false,"reason":"suspended"}'; end if;
  if v_feature is not null then
    select state into v_state from app.resolve_entitlements(p_tenant) where feature_key = v_feature;
    if v_state not in ('included','trial','limit_reached') then
      return jsonb_build_object('allowed', false, 'reason', v_state, 'feature', v_feature);
    end if;
  end if;
  return '{"allowed":true,"reason":"ok"}';
end $$;

create function app.can(p_tenant uuid, p_permission text, p_brand uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select (app.decide(p_tenant, p_permission, p_brand) ->> 'allowed')::boolean
$$;
create function app.require(p_tenant uuid, p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := app.decide(p_tenant, p_permission);
begin
  if not (d ->> 'allowed')::boolean then raise exception 'FORBIDDEN:%', d ->> 'reason' using errcode = '42501'; end if;
end $$;

create function public.authorize_action(p_tenant uuid, p_permission text, p_brand uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$ select app.decide(p_tenant, p_permission, p_brand) $$;

create function public.get_entitlements(p_tenant uuid)
returns table (feature_key text, name text, description text, category text, limit_type text, unit text,
               release_status text, requires_feature text, state text, has_access boolean, can_consume boolean,
               is_unlimited boolean, limit_value bigint, consumed bigint, reserved bigint, remaining bigint,
               period_start timestamptz, resets_at timestamptz, sort_order int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app.is_member(p_tenant) or app.platform_can('companies.view') or auth.role() = 'service_role') then
    raise exception 'FORBIDDEN:not_a_member' using errcode = '42501';
  end if;
  return query select * from app.resolve_entitlements(p_tenant);
end $$;

-- ---------------------------------------------------------------- concurrent resource limits
create function app.enforce_resource_limit() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_feature text := tg_argv[0]; e record; v_count bigint;
begin
  -- Serialise per tenant + feature: two simultaneous inserts cannot both take the last slot.
  perform pg_advisory_xact_lock(hashtextextended(new.tenant_id::text || ':' || v_feature, 0));
  select * into e from app.resolve_entitlements(new.tenant_id) r where r.feature_key = v_feature;
  if not coalesce(e.has_access, false) then
    raise exception 'FEATURE_LOCKED:%:%', v_feature, coalesce(e.state, 'not_included') using errcode = '42501';
  end if;
  v_count := app.resource_count(new.tenant_id, v_feature);   -- runs AFTER the write, so includes the new row
  if not e.is_unlimited and v_count > e.limit_value then
    raise exception 'LIMIT_REACHED:%', v_feature using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger brands_limit_insert after insert on public.brands for each row when (new.status = 'active')
  execute function app.enforce_resource_limit('brands');
create trigger brands_limit_restore after update of status on public.brands for each row
  when (old.status <> 'active' and new.status = 'active') execute function app.enforce_resource_limit('brands');
create trigger projects_limit_insert after insert on public.projects for each row when (new.status = 'active')
  execute function app.enforce_resource_limit('projects');
create trigger projects_limit_restore after update of status on public.projects for each row
  when (old.status <> 'active' and new.status = 'active') execute function app.enforce_resource_limit('projects');
create trigger memberships_limit_insert after insert on public.tenant_memberships for each row when (new.status = 'active')
  execute function app.enforce_resource_limit('users');
create trigger memberships_limit_restore after update of status on public.tenant_memberships for each row
  when (old.status <> 'active' and new.status = 'active') execute function app.enforce_resource_limit('users');
create trigger invitations_limit_insert after insert on public.invitations for each row
  execute function app.enforce_resource_limit('users');

-- ---------------------------------------------------------------- metered usage (service role only)
create function app.expire_reservations(p_tenant uuid default null, p_feature text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select * from public.usage_reservations
           where status = 'reserved' and expires_at <= now()
             and (p_tenant is null or tenant_id = p_tenant) and (p_feature is null or feature_key = p_feature)
           order by id for update skip locked loop
    update public.usage_counters set reserved = reserved - r.amount
      where tenant_id = r.tenant_id and feature_key = r.feature_key and period_start = r.period_start;
    update public.usage_reservations set status = 'expired', settled_at = now() where id = r.id;
    insert into public.usage_ledger (tenant_id, feature_key, reservation_id, event, amount, period_start)
      values (r.tenant_id, r.feature_key, r.id, 'expired', r.amount, r.period_start);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.reserve_usage(p_tenant uuid, p_feature text, p_amount bigint, p_idempotency_key text,
                                     p_ttl_seconds int default 3600) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e record; v_type text; v_period timestamptz; c record; r record; v_id uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  select limit_type into v_type from public.features where key = p_feature;
  if v_type is null or v_type in ('boolean','concurrent') then raise exception 'NOT_METERED:%', p_feature; end if;

  v_period := app.usage_period_start(p_tenant, v_type);
  insert into public.usage_counters (tenant_id, feature_key, period_start) values (p_tenant, p_feature, v_period) on conflict do nothing;
  -- Row lock is the serialisation point for this quota.
  perform 1 from public.usage_counters where tenant_id = p_tenant and feature_key = p_feature and period_start = v_period for update;

  select * into r from public.usage_reservations where tenant_id = p_tenant and idempotency_key = p_idempotency_key;
  if found then
    if r.feature_key <> p_feature or r.amount <> p_amount then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('ok', r.status in ('reserved','consumed'), 'reservation_id', r.id, 'status', r.status, 'replayed', true);
  end if;

  perform app.expire_reservations(p_tenant, p_feature);
  select * into c from public.usage_counters where tenant_id = p_tenant and feature_key = p_feature and period_start = v_period;
  select * into e from app.resolve_entitlements(p_tenant) x where x.feature_key = p_feature;
  if not e.has_access then return jsonb_build_object('ok', false, 'reason', e.state); end if;
  if not e.is_unlimited and c.consumed + c.reserved + p_amount > e.limit_value then
    return jsonb_build_object('ok', false, 'reason', 'limit_reached',
      'remaining', greatest(e.limit_value - c.consumed - c.reserved, 0), 'resets_at', e.resets_at);
  end if;

  update public.usage_counters set reserved = reserved + p_amount
    where tenant_id = p_tenant and feature_key = p_feature and period_start = v_period;
  insert into public.usage_reservations (tenant_id, feature_key, period_start, amount, idempotency_key, expires_at)
    values (p_tenant, p_feature, v_period, p_amount, p_idempotency_key, now() + make_interval(secs => p_ttl_seconds)) returning id into v_id;
  insert into public.usage_ledger (tenant_id, feature_key, reservation_id, event, amount, period_start)
    values (p_tenant, p_feature, v_id, 'reserved', p_amount, v_period);
  return jsonb_build_object('ok', true, 'reservation_id', v_id, 'status', 'reserved', 'replayed', false);
end $$;

create function app.settle_usage(p_reservation uuid, p_event text, p_actual bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v_actual bigint;
begin
  select * into r from public.usage_reservations where id = p_reservation;
  if not found then raise exception 'RESERVATION_NOT_FOUND'; end if;
  -- Same lock order as reserve_usage: counter first, then reservation.
  perform 1 from public.usage_counters where tenant_id = r.tenant_id and feature_key = r.feature_key and period_start = r.period_start for update;
  select * into r from public.usage_reservations where id = p_reservation for update;
  if r.status <> 'reserved' then return jsonb_build_object('ok', r.status = p_event, 'status', r.status); end if;
  v_actual := case when p_event = 'consumed' then coalesce(p_actual, r.amount) else 0 end;
  if v_actual < 0 or v_actual > r.amount then raise exception 'INVALID_AMOUNT'; end if;
  update public.usage_counters set reserved = reserved - r.amount, consumed = consumed + v_actual
    where tenant_id = r.tenant_id and feature_key = r.feature_key and period_start = r.period_start;
  update public.usage_reservations set status = p_event, consumed_amount = v_actual, settled_at = now() where id = r.id;
  insert into public.usage_ledger (tenant_id, feature_key, reservation_id, event, amount, period_start)
    values (r.tenant_id, r.feature_key, r.id, p_event, case when p_event = 'consumed' then v_actual else r.amount end, r.period_start);
  return jsonb_build_object('ok', true, 'status', p_event);
end $$;
create function public.consume_usage(p_reservation uuid, p_actual bigint default null) returns jsonb
language sql security definer set search_path = '' as $$ select app.settle_usage(p_reservation, 'consumed', p_actual) $$;
create function public.release_usage(p_reservation uuid) returns jsonb
language sql security definer set search_path = '' as $$ select app.settle_usage(p_reservation, 'released', null) $$;

create function public.check_rate_limit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds); v_count int;
begin
  insert into app.rate_limits as r (key, window_start, count) values (p_key, v_start, 1)
    on conflict (key, window_start) do update set count = r.count + 1 returning count into v_count;
  return v_count <= p_max;
end $$;
