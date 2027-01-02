-- Small steps inside a task, and reports that arrive by email every week or month.

-- ---------------------------------------------------------------- steps
create table public.task_steps (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  task_id uuid not null,
  title text not null check (length(title) between 1 and 160),
  done boolean not null default false,
  created_at timestamptz not null default clock_timestamp(), -- steps added together keep their order
  foreign key (tenant_id, task_id) references public.tasks (tenant_id, id) on delete cascade
);
create index task_steps_task_idx on public.task_steps (task_id, created_at);
create trigger task_steps_lock_tenant before update on public.task_steps for each row execute function app.lock_tenant_id();

/* One step for each line. People can also add steps to work given to them. */
create function public.add_task_steps(p_task uuid, p_titles text[]) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, true); v text; n int := 0;
begin
  foreach v in array coalesce(p_titles, '{}') loop
    v := left(trim(v), 160); continue when v = ''; n := n + 1;
    insert into public.task_steps (tenant_id, task_id, title) values (t.tenant_id, t.id, v);
  end loop;
  if n = 0 then raise exception 'TASK_STEP_EMPTY'; end if;
  if (select count(*) from public.task_steps where task_id = t.id) > 50 then raise exception 'TOO_MANY_STEPS'; end if;
end $$;
create function app.open_step(p_step uuid) returns public.task_steps language plpgsql security definer set search_path = '' as $$
declare s public.task_steps;
begin
  select * into s from public.task_steps where id = p_step;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.open_task(s.task_id, true);
  return s;
end $$;
create function public.set_task_step(p_step uuid, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s public.task_steps := app.open_step(p_step);
begin update public.task_steps set done = coalesce(p_done, false) where id = s.id; end $$;
create function public.delete_task_step(p_step uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.task_steps := app.open_step(p_step);
begin delete from public.task_steps where id = s.id; end $$;

-- The next task of a repeating one starts with the same steps, none of them done.
do $do$
declare f text := 'public.set_task_status(uuid,text)'; v text := replace(pg_get_functiondef(f::regprocedure), chr(13), ''); a text := 'perform app.insert_task(t.tenant_id, t.brand_id, t.title, t.details, t.priority, v_next, t.repeats, t.assigned_to, t.lead_id, t.made_by);';
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then raise exception 'unexpected %', f; end if;
  execute replace(v, a, 'insert into public.task_steps (tenant_id, task_id, title, created_at) select t.tenant_id, x.id, s.title, s.created_at
      from app.insert_task(t.tenant_id, t.brand_id, t.title, t.details, t.priority, v_next, t.repeats, t.assigned_to, t.lead_id, t.made_by) x join public.task_steps s on s.task_id = t.id;');
end $do$;

-- ---------------------------------------------------------------- reports by email
create table public.report_mails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid,                          -- null: every brand the reader may see
  every text not null check (every in ('week','month')),
  weekday int not null default 1 check (weekday between 1 and 7), -- Monday is 1. Monthly ones go out on the 1st
  hour int not null default 9 check (hour between 5 and 22),      -- India time
  readers uuid[] not null check (cardinality(readers) between 1 and 20),
  next_at timestamptz not null,
  last_sent_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index report_mails_tenant_idx on public.report_mails (tenant_id);
create index report_mails_due_idx on public.report_mails (next_at);
create index report_mails_brand_idx on public.report_mails (tenant_id, brand_id) where brand_id is not null;
create trigger report_mails_lock_tenant before update on public.report_mails for each row execute function app.lock_tenant_id();

create function app.next_report_time(p_every text, p_weekday int, p_hour int, p_after timestamptz) returns timestamptz language plpgsql stable set search_path = '' as $$
declare v_now timestamp := p_after at time zone 'Asia/Kolkata'; v timestamp;
begin
  if p_every = 'month' then
    v := date_trunc('month', v_now) + make_interval(hours => p_hour); if v <= v_now then v := date_trunc('month', v_now) + interval '1 month' + make_interval(hours => p_hour); end if;
  else
    v := date_trunc('week', v_now) + make_interval(days => p_weekday - 1, hours => p_hour); if v <= v_now then v := v + interval '7 days'; end if;
  end if;
  return v at time zone 'Asia/Kolkata';
end $$;

/* Someone may get a report by email only while they could open it themselves. */
create function app.may_read_report(p_tenant uuid, p_user uuid, p_brand uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.user_has_permission(p_user, p_tenant, 'analytics.view') and app.user_in_brand(p_tenant, p_user, p_brand)
$$;

create function public.save_report_mail(p_tenant uuid, p_mail uuid, p_brand uuid, p_every text, p_weekday int, p_hour int, p_readers uuid[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.report_mails; v_readers uuid[];
begin
  perform app.require_brand(p_tenant, 'analytics.export', p_brand);
  if not app.feature_access(p_tenant, 'module.analytics') then raise exception 'FEATURE_LOCKED:module.analytics'; end if;
  if p_brand is not null and not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select array_agg(distinct x) into v_readers from unnest(p_readers) x where x is not null;
  if v_readers is null or cardinality(v_readers) > 20 then raise exception 'REPORT_READERS'; end if;
  if exists (select 1 from unnest(v_readers) x where not app.may_read_report(p_tenant, x, p_brand)) then raise exception 'REPORT_READER_CANNOT_SEE'; end if;
  if p_every is null or p_every not in ('week','month') or p_weekday is null or p_weekday not between 1 and 7 or p_hour is null or p_hour not between 5 and 22 then raise exception 'INVALID_PERIOD'; end if;
  if p_mail is null then
    perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':report-mails', 0));
    if (select count(*) from public.report_mails where tenant_id = p_tenant) >= 20 then raise exception 'TOO_MANY_REPORT_MAILS'; end if;
    insert into public.report_mails (tenant_id, brand_id, every, weekday, hour, readers, next_at, created_by)
      values (p_tenant, p_brand, p_every, p_weekday, p_hour, v_readers, app.next_report_time(p_every, p_weekday, p_hour, now()), auth.uid()) returning * into m;
  else
    select * into m from public.report_mails where id = p_mail and tenant_id = p_tenant for update;
    if not found or (m.brand_id is not null and not app.can_access_brand(p_tenant, m.brand_id)) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    update public.report_mails set brand_id = p_brand, every = p_every, weekday = p_weekday, hour = p_hour, readers = v_readers, next_at = app.next_report_time(p_every, p_weekday, p_hour, now()) where id = m.id;
  end if;
  perform app.audit(p_tenant, 'report_mail.saved', 'report_mail', m.id::text, jsonb_build_object('every', p_every, 'readers', cardinality(v_readers)));
  return m.id;
end $$;
create function public.delete_report_mail(p_mail uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.report_mails;
begin
  select * into m from public.report_mails where id = p_mail for update;
  if not found or not app.is_member(m.tenant_id) or (m.brand_id is not null and not app.can_access_brand(m.tenant_id, m.brand_id)) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(m.tenant_id, 'analytics.export', m.brand_id);
  delete from public.report_mails where id = m.id;
  perform app.audit(m.tenant_id, 'report_mail.deleted', 'report_mail', m.id::text, '{}');
end $$;

/* Writes the emails that are due. Each reader's totals cover only the brands they may see. Run by the scheduler; safe to run twice at once. */
create function public.run_report_mails() returns int language plpgsql security definer set search_path = '' as $$
declare m public.report_mails; r record; n int := 0; v_day date; a date; b date; v_brands uuid[]; d int;
begin
  for m in select x.* from public.report_mails x join public.tenants t on t.id = x.tenant_id and t.status = 'active' where x.next_at <= now() order by x.next_at limit 100 for update of x skip locked loop
    v_day := (now() at time zone 'Asia/Kolkata')::date;
    -- The last whole week, Monday to Sunday, or the last whole month.
    if m.every = 'week' then b := date_trunc('week', v_day)::date - 1; a := b - 6; else b := date_trunc('month', v_day)::date - 1; a := date_trunc('month', b)::date; end if;
    d := b - a + 1;
    update public.report_mails set next_at = app.next_report_time(m.every, m.weekday, m.hour, now()), last_sent_at = now() where id = m.id;
    continue when not app.feature_access(m.tenant_id, 'module.analytics');
    for r in select p.id, p.email, t.name company, t.slug, (select name from public.brands where id = m.brand_id) brand from unnest(m.readers) u join public.profiles p on p.id = u join public.tenants t on t.id = m.tenant_id where app.may_read_report(m.tenant_id, u, m.brand_id) loop
      select coalesce(array_agg(x.id), '{}') into v_brands from public.brands x where x.tenant_id = m.tenant_id and (m.brand_id is null or x.id = m.brand_id) and app.user_in_brand(m.tenant_id, r.id, x.id);
      perform app.enqueue_email('report:' || m.id || ':' || b || ':' || r.id, r.email, 'report_ready', jsonb_build_object('company', r.company, 'slug', r.slug, 'brand', r.brand, 'brand_id', m.brand_id, 'from', a, 'to', b, 'every', m.every,
        'now', app.report_totals(m.tenant_id, v_brands, a, b), 'before', app.report_totals(m.tenant_id, v_brands, a - d, a - 1)));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- access
alter table public.task_steps enable row level security;
alter table public.report_mails enable row level security;
revoke all on public.task_steps, public.report_mails from anon, authenticated;
grant all on public.task_steps, public.report_mails to service_role;
grant select on public.task_steps, public.report_mails to authenticated;
create policy task_steps_read on public.task_steps for select to authenticated using (exists (select 1 from public.tasks t where t.id = task_id));
create policy report_mails_read on public.report_mails for select to authenticated using (app.can(tenant_id, 'analytics.export', brand_id) or app.has_support_access(tenant_id));
revoke all on function public.add_task_steps(uuid, text[]), app.open_step(uuid), public.set_task_step(uuid, boolean), public.delete_task_step(uuid), app.next_report_time(text, int, int, timestamptz), app.may_read_report(uuid, uuid, uuid),
  public.save_report_mail(uuid, uuid, uuid, text, int, int, uuid[]), public.delete_report_mail(uuid), public.run_report_mails() from public, anon, authenticated;
grant execute on function public.add_task_steps(uuid, text[]), public.set_task_step(uuid, boolean), public.delete_task_step(uuid), public.save_report_mail(uuid, uuid, uuid, text, int, int, uuid[]), public.delete_report_mail(uuid) to authenticated;
grant execute on function public.run_report_mails() to service_role;
