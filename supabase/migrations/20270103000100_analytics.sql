-- Reports: totals from leads, landing pages, posts and posters, next to advertising spend people type in.
-- Everything is counted here, for the brands the reader may see, so the page and the CSV can never disagree.

create table public.ad_spend (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  source text not null check (source in ('meta_ads','google_ads','social','website','whatsapp','event','referral','other')), -- the same names leads use
  campaign text not null default '' check (length(campaign) <= 120),
  from_day date not null,
  to_day date not null,
  amount_minor bigint not null check (amount_minor between 1 and 100000000000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_day between from_day and from_day + 365),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index ad_spend_days_idx on public.ad_spend (tenant_id, from_day desc);
create trigger ad_spend_touch before update on public.ad_spend for each row execute function app.touch_updated_at();
create trigger ad_spend_lock_tenant before update on public.ad_spend for each row execute function app.lock_tenant_id();

insert into public.permissions (key, module, description, feature_key, sort_order) values ('analytics.spend', 'Analytics', 'Enter advertising spend', 'module.analytics', 45);
update public.role_templates set permissions = permissions || array['analytics.spend'] where key in ('company_admin','marketing_manager','meta_ads_specialist','google_ads_specialist','finance_executive');
insert into public.role_permissions (tenant_id, role_id, permission_key)
  select r.tenant_id, r.id, 'analytics.spend' from public.roles r join public.role_templates t on t.key = r.key where r.is_system and 'analytics.spend' = any (t.permissions) on conflict do nothing;

create function public.save_ad_spend(p_tenant uuid, p_spend uuid, p_brand uuid, p_source text, p_campaign text, p_from date, p_to date, p_amount_minor bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.ad_spend; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform app.require_brand(p_tenant, 'analytics.spend', p_brand);
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 365 or p_to > v_today or p_from < v_today - 1095 then raise exception 'INVALID_SPEND_DATES'; end if;
  if p_amount_minor is null or p_amount_minor not between 1 and 100000000000 then raise exception 'INVALID_SPEND_AMOUNT'; end if;
  if p_spend is null then
    if (select count(*) from public.ad_spend where tenant_id = p_tenant) >= 5000 then raise exception 'TOO_MANY_SPENDS'; end if;
    insert into public.ad_spend (tenant_id, brand_id, source, campaign, from_day, to_day, amount_minor, created_by)
      values (p_tenant, p_brand, p_source, coalesce(trim(p_campaign), ''), p_from, p_to, p_amount_minor, auth.uid()) returning * into v;
  else
    select * into v from public.ad_spend where id = p_spend and tenant_id = p_tenant for update;
    if not found or not app.can_access_brand(p_tenant, v.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    update public.ad_spend set brand_id = p_brand, source = p_source, campaign = coalesce(trim(p_campaign), ''), from_day = p_from, to_day = p_to, amount_minor = p_amount_minor where id = v.id;
  end if;
  perform app.audit(p_tenant, case when p_spend is null then 'ad_spend.added' else 'ad_spend.changed' end, 'ad_spend', v.id::text,
    jsonb_build_object('source', p_source, 'from', p_from, 'to', p_to, 'amount_minor', p_amount_minor) || case when p_spend is null then '{}' else jsonb_build_object('previous_amount_minor', v.amount_minor) end);
  return v.id;
end $$;

create function public.delete_ad_spend(p_spend uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v public.ad_spend;
begin
  select * into v from public.ad_spend where id = p_spend for update;
  if not found or not app.is_member(v.tenant_id) or not app.can_access_brand(v.tenant_id, v.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(v.tenant_id, 'analytics.spend', v.brand_id);
  delete from public.ad_spend where id = v.id;
  perform app.audit(v.tenant_id, 'ad_spend.deleted', 'ad_spend', v.id::text, jsonb_build_object('source', v.source, 'from', v.from_day, 'to', v.to_day, 'amount_minor', v.amount_minor));
end $$;

-- ---------------------------------------------------------------- counting
/* Spend that falls inside the period. An entry that only partly overlaps is shared out evenly by day, and marked as an estimate. */
create function app.spend_between(p_tenant uuid, p_brands uuid[], p_from date, p_to date) returns table (source text, campaign text, amount numeric, estimated boolean)
language sql stable security definer set search_path = '' as $$
  select s.source, s.campaign, s.amount_minor::numeric * (least(s.to_day, p_to) - greatest(s.from_day, p_from) + 1) / (s.to_day - s.from_day + 1), s.from_day < p_from or s.to_day > p_to
  from public.ad_spend s where s.tenant_id = p_tenant and s.brand_id = any (p_brands) and s.from_day <= p_to and s.to_day >= p_from
$$;

/* A new lead counts on the day it arrived, a sale on the day it was won. That keeps two periods comparable. */
create function app.report_totals(p_tenant uuid, p_brands uuid[], p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select p_from::timestamp at time zone 'Asia/Kolkata' a, (p_to + 1)::timestamp at time zone 'Asia/Kolkata' b),
  won as (select l.value_minor from public.leads l join public.lead_stages s on s.id = l.stage_id and s.kind = 'won', t where l.tenant_id = p_tenant and l.brand_id = any (p_brands) and l.stage_changed_at >= t.a and l.stage_changed_at < t.b),
  sp as (select * from app.spend_between(p_tenant, p_brands, p_from, p_to)),
  pg as (select coalesce(sum(d.views), 0) v, coalesce(sum(d.clicks), 0) c, coalesce(sum(d.enquiries), 0) e from public.landing_page_days d join public.landing_pages p on p.id = d.page_id
         where d.tenant_id = p_tenant and p.brand_id = any (p_brands) and d.day between p_from and p_to)
  select jsonb_build_object(
    'leads', (select count(*) from public.leads l, t where l.tenant_id = p_tenant and l.brand_id = any (p_brands) and l.created_at >= t.a and l.created_at < t.b),
    'won', (select count(*) from won), 'won_value', (select coalesce(sum(value_minor), 0) from won), 'won_without_value', (select count(*) from won where value_minor is null),
    'spend', (select coalesce(round(sum(amount)), 0) from sp), 'spend_entries', (select count(*) from sp), 'spend_estimated', (select coalesce(bool_or(estimated), false) from sp),
    'views', pg.v, 'clicks', pg.c, 'enquiries', pg.e,
    'posts', (select count(*) from public.social_deliveries d join public.social_posts p on p.id = d.post_id, t where d.tenant_id = p_tenant and p.brand_id = any (p_brands) and d.status = 'posted' and d.settled_at >= t.a and d.settled_at < t.b),
    'posters', (select count(*) from public.designs d, t where d.tenant_id = p_tenant and d.brand_id = any (p_brands) and d.current_version_id is not null and d.created_at >= t.a and d.created_at < t.b))
  from pg
$$;

create function public.marketing_report(p_tenant uuid, p_from date, p_to date, p_brand uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_brands uuid[]; n int; a timestamptz; b timestamptz;
begin
  perform app.require_brand(p_tenant, 'analytics.view', p_brand);
  -- Looking back at old reports stays possible after the plan ends, but a plan that never had reports does not get them.
  if not exists (select 1 from app.resolve_entitlements(p_tenant) where feature_key = 'module.analytics' and state in ('included','trial','limit_reached','suspended','subscription_expired')) then raise exception 'FEATURE_LOCKED:module.analytics'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 365 or p_from < date '2020-01-01' or p_to > date '2100-01-01' then raise exception 'INVALID_PERIOD'; end if;
  select coalesce(array_agg(x.id), '{}') into v_brands from public.brands x where x.tenant_id = p_tenant and (p_brand is null or x.id = p_brand) and app.can_access_brand(p_tenant, x.id);
  n := p_to - p_from + 1; a := p_from::timestamp at time zone 'Asia/Kolkata'; b := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'previous_from', p_from - n, 'previous_to', p_from - 1, 'made_at', now(),
    'now', app.report_totals(p_tenant, v_brands, p_from, p_to), 'before', app.report_totals(p_tenant, v_brands, p_from - n, p_from - 1),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'leads', coalesce(x.c, 0)) order by d) from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
      left join (select (created_at at time zone 'Asia/Kolkata')::date as day, count(*) c from public.leads where tenant_id = p_tenant and brand_id = any (v_brands) and created_at >= a and created_at < b group by 1) x on x.day = d::date),
    'channels', (select coalesce(jsonb_agg(c order by c.leads desc, c.spend desc, c.key), '[]') from (
      select source as key, sum(leads)::bigint leads, sum(won)::bigint won, sum(value)::bigint won_value, round(sum(spend))::bigint spend, bool_or(estimated) estimated from (
        select source, count(*) leads, 0 won, 0 value, 0 spend, false estimated from public.leads where tenant_id = p_tenant and brand_id = any (v_brands) and created_at >= a and created_at < b group by 1
        union all select l.source, 0, count(*), coalesce(sum(l.value_minor), 0), 0, false from public.leads l join public.lead_stages s on s.id = l.stage_id and s.kind = 'won' where l.tenant_id = p_tenant and l.brand_id = any (v_brands) and l.stage_changed_at >= a and l.stage_changed_at < b group by 1
        union all select source, 0, 0, 0, sum(amount), bool_or(estimated) from app.spend_between(p_tenant, v_brands, p_from, p_to) group by 1) u group by 1) c),
    'campaigns', (select coalesce(jsonb_agg(c order by c.leads desc, c.spend desc, c.key), '[]') from (
      select coalesce(min(campaign) filter (where leads > 0), min(campaign)) as key, sum(leads)::bigint leads, sum(won)::bigint won, sum(value)::bigint won_value, round(sum(spend))::bigint spend, bool_or(estimated) estimated from (
        select campaign, count(*) leads, 0 won, 0 value, 0 spend, false estimated from public.leads where tenant_id = p_tenant and brand_id = any (v_brands) and created_at >= a and created_at < b and campaign <> '' group by 1
        union all select l.campaign, 0, count(*), coalesce(sum(l.value_minor), 0), 0, false from public.leads l join public.lead_stages s on s.id = l.stage_id and s.kind = 'won' where l.tenant_id = p_tenant and l.brand_id = any (v_brands) and l.campaign <> '' and l.stage_changed_at >= a and l.stage_changed_at < b group by 1
        union all select campaign, 0, 0, 0, sum(amount), bool_or(estimated) from app.spend_between(p_tenant, v_brands, p_from, p_to) where campaign <> '' group by 1) u group by lower(campaign) order by 2 desc, 5 desc limit 25) c),
    'pages', (select coalesce(jsonb_agg(c order by c.views desc, c.name), '[]') from (
      select p.id, p.name, sum(d.views) views, sum(d.clicks) clicks, sum(d.enquiries) enquiries from public.landing_page_days d join public.landing_pages p on p.id = d.page_id
      where d.tenant_id = p_tenant and p.brand_id = any (v_brands) and d.day between p_from and p_to group by p.id, p.name order by 3 desc limit 25) c),
    'posts', (select coalesce(jsonb_agg(c order by c.n desc, c.name), '[]') from (
      select coalesce(ch.name, d.channel) as name, count(*) n from public.social_deliveries d join public.social_posts p on p.id = d.post_id left join public.social_channels ch on ch.key = d.channel
      where d.tenant_id = p_tenant and p.brand_id = any (v_brands) and d.status = 'posted' and d.settled_at >= a and d.settled_at < b group by 1) c),
    -- Colleagues' figures are for people who may see everyone's leads.
    'people', case when app.has_permission(p_tenant, 'leads.view_all') then (select coalesce(jsonb_agg(c order by c.won desc, c.leads desc, c.name), '[]') from (
      select case when u.assigned_to is null then null else coalesce(nullif(pr.full_name, ''), pr.email) end as name, sum(leads)::bigint leads, sum(waiting)::bigint waiting, sum(won)::bigint won, sum(value)::bigint won_value from (
        select l.assigned_to, count(*) leads, count(*) filter (where l.last_contact_at is null and s.kind = 'open') waiting, 0 won, 0 value from public.leads l join public.lead_stages s on s.id = l.stage_id where l.tenant_id = p_tenant and l.brand_id = any (v_brands) and l.created_at >= a and l.created_at < b group by 1
        union all select l.assigned_to, 0, 0, count(*), coalesce(sum(l.value_minor), 0) from public.leads l join public.lead_stages s on s.id = l.stage_id and s.kind = 'won' where l.tenant_id = p_tenant and l.brand_id = any (v_brands) and l.stage_changed_at >= a and l.stage_changed_at < b group by 1) u
      left join public.profiles pr on pr.id = u.assigned_to group by u.assigned_to, pr.full_name, pr.email) c) end,
    'latest', jsonb_build_object(
      'leads', (select max(created_at) from public.leads where tenant_id = p_tenant and brand_id = any (v_brands)),
      'pages', (select max(d.day) from public.landing_page_days d join public.landing_pages p on p.id = d.page_id where d.tenant_id = p_tenant and p.brand_id = any (v_brands)),
      'posts', (select max(d.settled_at) from public.social_deliveries d join public.social_posts p on p.id = d.post_id where d.tenant_id = p_tenant and p.brand_id = any (v_brands) and d.status = 'posted'),
      'spend', (select max(updated_at) from public.ad_spend where tenant_id = p_tenant and brand_id = any (v_brands))));
end $$;

/* The same report for a file. Downloading is its own permission, and is recorded. */
create function public.export_marketing_report(p_tenant uuid, p_from date, p_to date, p_brand uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform app.require_brand(p_tenant, 'analytics.export', p_brand);
  r := public.marketing_report(p_tenant, p_from, p_to, p_brand);
  perform app.audit(p_tenant, 'report.exported', 'report', null, jsonb_build_object('from', p_from, 'to', p_to, 'brand', p_brand));
  return r;
end $$;

-- ---------------------------------------------------------------- access
alter table public.ad_spend enable row level security;
revoke all on public.ad_spend from anon, authenticated;
grant all on public.ad_spend to service_role;
grant select on public.ad_spend to authenticated;
create policy ad_spend_read on public.ad_spend for select to authenticated using (app.can(tenant_id, 'analytics.view', brand_id) or app.can(tenant_id, 'analytics.spend', brand_id) or app.has_support_access(tenant_id));
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('spend_between','report_totals')) or (n.nspname = 'public' and p.proname in ('save_ad_spend','delete_ad_spend','marketing_report','export_marketing_report')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

update public.features set release_status = 'beta', description = 'Leads, sales, landing pages and posts in one report, next to the advertising spend you enter.' where key = 'module.analytics';
