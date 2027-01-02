-- Marketing Strategy: what a brand wants from a period, who it talks to, and how the budget is shared between channels.
-- How it is going is read from the marketing report, never typed here.
create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  goal text not null check (goal in ('leads','sales','awareness','visits','repeat','launch')),
  status text not null default 'draft' check (status in ('draft','active','finished')),
  from_day date not null,
  to_day date not null check (to_day between from_day and from_day + 365),
  audience text not null default '' check (length(audience) <= 2000),
  message text not null default '' check (length(message) <= 2000),
  notes text not null default '' check (length(notes) <= 4000),
  budget_minor bigint check (budget_minor between 0 and 100000000000),
  target_leads int check (target_leads between 1 and 10000000),
  target_won int check (target_won between 1 and 10000000),
  channels jsonb not null default '[]' check (jsonb_typeof(channels) = 'array'), -- [{channel, share, plan}], share is a percentage of the budget
  version int not null default 1,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index strategies_list_idx on public.strategies (tenant_id, from_day desc);
create index strategies_brand_idx on public.strategies (tenant_id, brand_id);
create index strategies_created_by_idx on public.strategies (created_by) where created_by is not null;
create index strategies_updated_by_idx on public.strategies (updated_by) where updated_by is not null;
create trigger strategies_touch before update on public.strategies for each row execute function app.touch_updated_at();
create trigger strategies_lock_tenant before update on public.strategies for each row execute function app.lock_tenant_id();
alter table public.strategies enable row level security;
revoke all on public.strategies from anon, authenticated;
grant all on public.strategies to service_role;
grant select on public.strategies to authenticated;
create policy strategies_read on public.strategies for select to authenticated using (app.can(tenant_id, 'tasks.view', brand_id) or app.has_support_access(tenant_id));

/* Whoever plans the team's tasks plans the strategy, as with the calendar. */
create function public.save_strategy(p_tenant uuid, p_strategy uuid, p_version int, p_brand uuid, p_name text, p_goal text, p_from date, p_to date, p_audience text, p_message text, p_notes text, p_budget_minor bigint, p_leads int, p_won int, p_channels jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.strategies; v_name text := trim(coalesce(p_name, '')); v_channels jsonb := '[]'; x jsonb; v_share numeric; v_total numeric := 0;
begin
  if p_strategy is not null then
    select * into s from public.strategies where id = p_strategy and tenant_id = p_tenant for update;
    if not found or not app.can(p_tenant, 'tasks.view', s.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    perform app.require_tasks(p_tenant, s.brand_id);
    if s.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  end if;
  if p_brand is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_tasks(p_tenant, p_brand);
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_brand is distinct from s.brand_id and not exists (select 1 from public.brands where id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if length(v_name) not between 1 and 120 or p_goal is null or p_goal not in ('leads','sales','awareness','visits','repeat','launch') then raise exception 'INVALID_STRATEGY'; end if;
  if greatest(length(coalesce(p_audience, '')), length(coalesce(p_message, ''))) > 2000 or length(coalesce(p_notes, '')) > 4000 then raise exception 'INVALID_STRATEGY'; end if;
  if p_from is null or p_to is null or p_from < date '2020-01-01' or p_from > current_date + 1830 or p_to not between p_from and p_from + 365 then raise exception 'INVALID_STRATEGY_DAYS'; end if;
  if p_budget_minor not between 0 and 100000000000 or p_leads not between 1 and 10000000 or p_won not between 1 and 10000000 then raise exception 'INVALID_STRATEGY_TARGET'; end if;
  if jsonb_typeof(coalesce(p_channels, '[]')) <> 'array' or jsonb_array_length(coalesce(p_channels, '[]')) > 12 then raise exception 'INVALID_STRATEGY_CHANNELS'; end if;
  for x in select value from jsonb_array_elements(coalesce(p_channels, '[]')) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'channel', '') not in ('meta_ads','google_ads','social','website','whatsapp','email','event','referral','other') or length(coalesce(x ->> 'plan', '')) > 500
      or coalesce(x ->> 'share', '') !~ '^[0-9]{1,3}$' or exists (select 1 from jsonb_array_elements(v_channels) v where v.value ->> 'channel' = x ->> 'channel') then raise exception 'INVALID_STRATEGY_CHANNELS'; end if;
    v_share := (x ->> 'share')::numeric; v_total := v_total + v_share;
    v_channels := v_channels || jsonb_build_object('channel', x ->> 'channel', 'share', v_share, 'plan', trim(coalesce(x ->> 'plan', '')));
  end loop;
  if v_total > 100 then raise exception 'STRATEGY_OVER_BUDGET'; end if;
  if p_strategy is null then
    if (select count(*) from public.strategies where tenant_id = p_tenant) >= 500 then raise exception 'TOO_MANY_STRATEGIES'; end if;
    insert into public.strategies (tenant_id, brand_id, name, goal, from_day, to_day, audience, message, notes, budget_minor, target_leads, target_won, channels, created_by, updated_by)
    values (p_tenant, p_brand, v_name, p_goal, p_from, p_to, trim(coalesce(p_audience, '')), trim(coalesce(p_message, '')), trim(coalesce(p_notes, '')), p_budget_minor, p_leads, p_won, v_channels, auth.uid(), auth.uid()) returning * into s;
    perform app.audit(p_tenant, 'strategy.created', 'strategy', s.id::text, jsonb_build_object('name', v_name));
  else
    update public.strategies set brand_id = p_brand, name = v_name, goal = p_goal, from_day = p_from, to_day = p_to, audience = trim(coalesce(p_audience, '')), message = trim(coalesce(p_message, '')), notes = trim(coalesce(p_notes, '')),
      budget_minor = p_budget_minor, target_leads = p_leads, target_won = p_won, channels = v_channels, version = version + 1, updated_by = auth.uid() where id = s.id;
    perform app.audit(p_tenant, 'strategy.changed', 'strategy', s.id::text, jsonb_build_object('name', v_name));
  end if;
  return s.id;
end $$;
create function app.open_strategy(p_strategy uuid) returns public.strategies language plpgsql security definer set search_path = '' as $$
declare s public.strategies;
begin
  select * into s from public.strategies where id = p_strategy for update;
  if not found or not app.can(s.tenant_id, 'tasks.view', s.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_tasks(s.tenant_id, s.brand_id); return s;
end $$;
create function public.set_strategy_status(p_strategy uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.strategies := app.open_strategy(p_strategy);
begin
  if p_status is null or p_status not in ('draft','active','finished') then raise exception 'INVALID_STRATEGY'; end if;
  if s.status = p_status then return; end if;
  update public.strategies set status = p_status, updated_by = auth.uid() where id = s.id;
  perform app.audit(s.tenant_id, 'strategy.' || p_status, 'strategy', s.id::text, jsonb_build_object('name', s.name));
end $$;
create function public.delete_strategy(p_strategy uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.strategies := app.open_strategy(p_strategy);
begin
  delete from public.strategies where id = s.id;
  perform app.audit(s.tenant_id, 'strategy.deleted', 'strategy', s.id::text, jsonb_build_object('name', s.name));
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'app' and p.proname = 'open_strategy') or (n.nspname = 'public' and p.proname in ('save_strategy','set_strategy_status','delete_strategy')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('write-a-marketing-strategy', 'guides', 'Write a marketing strategy', 'Set a goal, share out the budget, and see how it’s going.', 4, 'Open Marketing Strategy in your workspace and choose New strategy.

1. Choose the brand, the goal and the dates.
2. Say who you want to reach and what they should remember.
3. Enter a budget and targets if you have them. You can leave them empty.
4. Give each channel a share of the budget. The amounts are worked out for you.
5. Choose Start when everyone agrees.

## See how it’s going

If you can see reports, the page shows the leads, sales and spend of that brand in those dates next to your targets. Spend is what your team entered in Analytics.

Starting a strategy doesn’t publish or spend anything.', true);
