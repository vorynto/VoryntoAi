-- Appointments: pages where customers choose a time, and visits, calls and meetings with a lead.
-- Times are India time. A customer's link is a long random token, and everything they do goes through four server-only functions.

create table public.booking_pages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  title text not null check (length(trim(title)) between 1 and 120),
  intro text not null default '' check (length(intro) <= 600),
  minutes int not null check (minutes between 5 and 480),
  gap_minutes int not null default 0 check (gap_minutes between 0 and 240),
  place_kind text not null check (place_kind in ('visit','phone','video','customer')),
  place text not null default '' check (length(place) <= 300),
  hours jsonb not null, -- [{"day":1,"from":"10:00","to":"13:00"}], Monday is 1
  notice_hours int not null default 2 check (notice_hours between 0 and 336),
  days_ahead int not null default 30 check (days_ahead between 1 and 180),
  stage_id uuid references public.lead_stages (id) on delete set null, -- where a lead goes when they book
  is_open boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index booking_pages_brand_idx on public.booking_pages (tenant_id, brand_id);
create index booking_pages_stage_idx on public.booking_pages (stage_id) where stage_id is not null;
create index booking_pages_maker_idx on public.booking_pages (created_by);
create trigger booking_pages_touch before update on public.booking_pages for each row execute function app.touch_updated_at();

/* Who takes the appointments of a page. */
create table public.booking_hosts (
  page_id uuid not null,
  tenant_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (page_id, user_id),
  foreign key (tenant_id, page_id) references public.booking_pages (tenant_id, id) on delete cascade
);
create index booking_hosts_page_idx on public.booking_hosts (tenant_id, page_id);
create index booking_hosts_person_idx on public.booking_hosts (user_id);

/* Days nobody can book: for everyone, or for one person. */
create table public.booking_days_off (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  from_day date not null,
  to_day date not null check (to_day between from_day and from_day + 366),
  reason text not null default '' check (length(reason) <= 120),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index booking_days_off_tenant_idx on public.booking_days_off (tenant_id, to_day);
create index booking_days_off_person_idx on public.booking_days_off (user_id);
create index booking_days_off_maker_idx on public.booking_days_off (created_by);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  lead_id uuid not null,
  page_id uuid references public.booking_pages (id) on delete set null,
  host_id uuid references public.profiles (id) on delete set null,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  title text not null check (length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  place_kind text not null check (place_kind in ('visit','phone','video','customer')),
  place text not null default '' check (length(place) <= 300),
  note text not null default '' check (length(note) <= 1000),
  -- As they were given for this appointment. Someone who takes it may not be able to open the lead.
  name text not null check (length(name) between 1 and 120),
  phone text not null default '' check (length(phone) <= 30),
  email text not null default '' check (length(email) <= 254),
  tell_customer boolean not null default false, -- they booked it themselves, or a colleague ticked the box
  status text not null default 'booked' check (status in ('booked','came','missed','cancelled')),
  cancelled_by text check (cancelled_by in ('customer','team')),
  cancel_reason text not null default '' check (length(cancel_reason) <= 300),
  set_at timestamptz not null default now(), -- when this time was chosen
  reminded_at timestamptz,
  host_reminded_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null, -- null: the customer booked it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours'),
  check ((status = 'cancelled') = (cancelled_by is not null)),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index appointments_when_idx on public.appointments (tenant_id, starts_at);
create index appointments_brand_idx on public.appointments (tenant_id, brand_id);
create index appointments_lead_idx on public.appointments (tenant_id, lead_id, starts_at desc);
create index appointments_lead_only_idx on public.appointments (lead_id);
create index appointments_page_idx on public.appointments (page_id);
create index appointments_host_idx on public.appointments (host_id, starts_at);
create index appointments_due_idx on public.appointments (starts_at) where status = 'booked';
create index appointments_maker_idx on public.appointments (created_by);
create trigger appointments_touch before update on public.appointments for each row execute function app.touch_updated_at();

alter table public.booking_pages enable row level security;
alter table public.booking_hosts enable row level security;
alter table public.booking_days_off enable row level security;
alter table public.appointments enable row level security;
revoke all on public.booking_pages, public.booking_hosts, public.booking_days_off, public.appointments from anon, authenticated;
grant select on public.booking_pages, public.booking_hosts, public.booking_days_off to authenticated;
-- The customer's link lets anyone change the appointment, so the team doesn't read it.
grant select (id, tenant_id, brand_id, lead_id, page_id, host_id, title, starts_at, ends_at, place_kind, place, note, name, phone, email, tell_customer, status, cancelled_by, cancel_reason, created_by, created_at, updated_at) on public.appointments to authenticated;
grant select, insert, update, delete on public.booking_pages, public.booking_hosts, public.booking_days_off, public.appointments to service_role;
create policy booking_pages_read on public.booking_pages for select to authenticated using (brand_id = any ((select app.lead_brands(false))::uuid[]) or brand_id = any ((select app.lead_brands(true))::uuid[]));
create policy booking_hosts_read on public.booking_hosts for select to authenticated using (exists (select 1 from public.booking_pages g where g.id = page_id));
create policy booking_days_off_read on public.booking_days_off for select to authenticated using (app.can(tenant_id, 'leads.view', null) or app.has_support_access(tenant_id));
create policy appointments_read on public.appointments for select to authenticated using (exists (select 1 from public.leads l where l.id = lead_id) or (host_id = (select auth.uid()) and brand_id = any ((select app.lead_brands(false))::uuid[])));

alter table public.lead_activities drop constraint lead_activities_kind_check, add constraint lead_activities_kind_check check (kind in ('created','enquiry','note','call','whatsapp','email','meeting','stage','assigned','follow_up','consent','edited','appointment'));
alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check check (kind in ('lead','task','approval','post','billing','automation','support','chat','site','ad','visit'));
alter table public.notification_settings drop constraint notification_settings_kind_check, add constraint notification_settings_kind_check check (kind in ('lead','task','approval','post','automation','support','chat','site','ad','visit'));
alter table public.automations drop constraint automations_trigger_check, add constraint automations_trigger_check check (trigger in ('lead_created','lead_enquiry','lead_stage','lead_waiting','schedule','visit_booked','visit_came','visit_missed','visit_cancelled'));

/* One change to a company's appointments at a time, so nobody is booked twice. Always taken before the lock on leads and before any row. */
create function app.lock_visits(p_tenant uuid) returns void language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':visits', 0))
$$;
create function app.host_busy(p_host uuid, p_from timestamptz, p_to timestamptz, p_except uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.appointments a where a.host_id = p_host and a.status = 'booked' and a.starts_at < p_to and a.ends_at > p_from and a.id is distinct from p_except)
$$;
/* The times of one day that can be booked, and who is free at each. */
create function app.free_times(g public.booking_pages, p_day date, p_except uuid) returns table (starts_at timestamptz, hosts uuid[]) language sql stable security definer set search_path = '' as $$
  with who as (select h.user_id from public.booking_hosts h where h.page_id = g.id and app.can_hold_lead(g.tenant_id, h.user_id, g.brand_id)
      and not exists (select 1 from public.booking_days_off o where o.tenant_id = g.tenant_id and (o.user_id is null or o.user_id = h.user_id) and p_day between o.from_day and o.to_day)),
  slots as (select distinct (p_day + (w ->> 'from')::time + make_interval(mins => n * (g.minutes + g.gap_minutes))) at time zone 'Asia/Kolkata' as s
      from jsonb_array_elements(g.hours) w, generate_series(0, 287) n
      where (w ->> 'day')::int = extract(isodow from p_day) and p_day + (w ->> 'from')::time + make_interval(mins => n * (g.minutes + g.gap_minutes) + g.minutes) <= p_day + (w ->> 'to')::time)
  select s, array_agg(who.user_id order by who.user_id) from slots cross join who
  where p_day between (now() at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date + g.days_ahead and s >= now() + make_interval(hours => g.notice_hours) and s > now()
    and not app.host_busy(who.user_id, s - make_interval(mins => g.gap_minutes), s + make_interval(mins => g.minutes + g.gap_minutes), p_except)
  group by s order by s
$$;
/* Writes it in the lead's history, tells whoever takes it unless they did it themselves, and tells the customer where that was agreed. */
create function app.tell_visit(v public.appointments, p_event text, p_by text) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads; b text;
begin
  select * into l from public.leads where id = v.lead_id; select name into b from public.brands where id = v.brand_id;
  perform app.log_lead(l, 'appointment', case when p_event = 'cancelled' then v.cancel_reason when p_event = 'booked' then v.note end, jsonb_build_object('event', p_event, 'title', v.title, 'at', v.starts_at, 'by', p_by));
  if v.host_id is distinct from auth.uid() then
    perform app.notify(v.tenant_id, v.host_id, 'visit', 'visit_' || p_event, 'visit:' || v.id || ':' || p_event || ':' || v.host_id || ':' || extract(epoch from clock_timestamp()), jsonb_build_object('name', v.name, 'visit', v.id, 'title', v.title, 'at', v.starts_at, 'by', p_by, 'lead', v.lead_id), 'visit_' || p_event, v.lead_id);
  end if;
  if v.tell_customer and v.email <> '' then
    perform app.enqueue_email('booking:' || v.id || ':' || p_event || ':' || extract(epoch from clock_timestamp()), v.email, 'booking_' || p_event, jsonb_build_object('brand', b, 'title', v.title, 'at', v.starts_at, 'place_kind', v.place_kind, 'place', v.place, 'visit', v.token, 'by', p_by, 'lead', v.lead_id));
  end if;
end $$;

-- What the team does.

create function public.save_booking_page(p_tenant uuid, p_page uuid, p_brand uuid, p_fields jsonb, p_hosts uuid[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare g public.booking_pages; v_brand uuid; v_hours jsonb; w jsonb; h uuid; v_stage uuid; n int;
begin
  if p_page is not null then
    select * into g from public.booking_pages where id = p_page and tenant_id = p_tenant for update;
    if not found or not app.is_member(p_tenant) then raise exception 'NOT_FOUND'; end if;
  end if;
  v_brand := coalesce(g.brand_id, p_brand); perform app.require_crm(p_tenant, v_brand, 'leads.manage'); if v_brand is null then raise exception 'NOT_FOUND'; end if;
  foreach w in array array[p_fields -> 'minutes', p_fields -> 'gap_minutes', p_fields -> 'notice_hours', p_fields -> 'days_ahead'] loop if coalesce(w #>> '{}', '') !~ '^\d{1,4}$' then raise exception 'INVALID_BOOKING_PAGE'; end if; end loop;
  if jsonb_typeof(p_fields -> 'hours') is distinct from 'array' or jsonb_array_length(p_fields -> 'hours') not between 1 and 21 then raise exception 'BOOKING_HOURS'; end if;
  for w in select value from jsonb_array_elements(p_fields -> 'hours') loop
    if coalesce(w ->> 'day', '') !~ '^[1-7]$' or coalesce(w ->> 'from', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or coalesce(w ->> 'to', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'BOOKING_HOURS'; end if;
    if current_date + (w ->> 'from')::time + make_interval(mins => greatest((p_fields ->> 'minutes')::int, 1)) > current_date + (w ->> 'to')::time then raise exception 'BOOKING_HOURS'; end if;
  end loop;
  select jsonb_agg(jsonb_build_object('day', (x ->> 'day')::int, 'from', x ->> 'from', 'to', x ->> 'to') order by x ->> 'day', x ->> 'from') into v_hours from jsonb_array_elements(p_fields -> 'hours') x;
  if exists (select 1 from jsonb_array_elements(v_hours) with ordinality a(x, i) join jsonb_array_elements(v_hours) with ordinality b(y, j) on i < j and x -> 'day' = y -> 'day' and x ->> 'to' > y ->> 'from') then raise exception 'BOOKING_HOURS'; end if;
  if coalesce(p_fields ->> 'place_kind', '') = 'visit' and trim(coalesce(p_fields ->> 'place', '')) = '' then raise exception 'BOOKING_PLACE'; end if;
  if nullif(p_fields ->> 'stage', '') is not null then
    select id into v_stage from public.lead_stages where tenant_id = p_tenant and kind = 'open' and id::text = p_fields ->> 'stage'; if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  if coalesce(cardinality(p_hosts), 0) not between 1 and 50 then raise exception 'BOOKING_HOSTS'; end if;
  foreach h in array p_hosts loop if h is null or not app.can_hold_lead(p_tenant, h, v_brand) then raise exception 'INVALID_ASSIGNEE'; end if; end loop;
  if p_page is null then
    select count(*) into n from public.booking_pages where tenant_id = p_tenant; if n >= 50 then raise exception 'TOO_MANY_BOOKING_PAGES'; end if;
    insert into public.booking_pages (tenant_id, brand_id, title, intro, minutes, gap_minutes, place_kind, place, hours, notice_hours, days_ahead, stage_id, created_by)
      values (p_tenant, v_brand, trim(p_fields ->> 'title'), trim(coalesce(p_fields ->> 'intro', '')), (p_fields ->> 'minutes')::int, (p_fields ->> 'gap_minutes')::int, p_fields ->> 'place_kind', trim(coalesce(p_fields ->> 'place', '')), v_hours, (p_fields ->> 'notice_hours')::int, (p_fields ->> 'days_ahead')::int, v_stage, auth.uid()) returning * into g;
  else
    update public.booking_pages set title = trim(p_fields ->> 'title'), intro = trim(coalesce(p_fields ->> 'intro', '')), minutes = (p_fields ->> 'minutes')::int, gap_minutes = (p_fields ->> 'gap_minutes')::int, place_kind = p_fields ->> 'place_kind', place = trim(coalesce(p_fields ->> 'place', '')),
      hours = v_hours, notice_hours = (p_fields ->> 'notice_hours')::int, days_ahead = (p_fields ->> 'days_ahead')::int, stage_id = v_stage, is_open = coalesce((p_fields ->> 'open')::boolean, false) where id = g.id returning * into g;
  end if;
  delete from public.booking_hosts where page_id = g.id and user_id <> all (p_hosts);
  insert into public.booking_hosts (page_id, tenant_id, user_id) select g.id, p_tenant, u from (select distinct unnest(p_hosts) u) x on conflict do nothing;
  perform app.audit(p_tenant, case when p_page is null then 'booking_page.created' else 'booking_page.updated' end, 'booking_page', g.id::text, jsonb_build_object('name', g.title, 'open', g.is_open));
  return g.id;
end $$;
/* Appointments already made stay. Their customers can still cancel them. */
create function public.delete_booking_page(p_page uuid) returns void language plpgsql security definer set search_path = '' as $$
declare g public.booking_pages;
begin
  select * into g from public.booking_pages where id = p_page for update; if not found or not app.is_member(g.tenant_id) then raise exception 'NOT_FOUND'; end if;
  perform app.require_crm(g.tenant_id, g.brand_id, 'leads.manage'); delete from public.booking_pages where id = g.id;
  perform app.audit(g.tenant_id, 'booking_page.deleted', 'booking_page', g.id::text, jsonb_build_object('name', g.title));
end $$;
/* Your own days, or anyone's if you manage leads. Answers how many appointments are already booked then: they stay. */
create function public.add_days_off(p_tenant uuid, p_user uuid, p_from date, p_to date, p_reason text) returns int language plpgsql security definer set search_path = '' as $$
begin
  if p_user is not distinct from auth.uid() then perform app.require_crm(p_tenant, null, 'leads.edit'); else perform app.require_crm(p_tenant, null, 'leads.manage'); end if;
  if p_user is not null and not app.user_in_brand(p_tenant, p_user, null) then raise exception 'INVALID_ASSIGNEE'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 366 or p_to < (now() at time zone 'Asia/Kolkata')::date then raise exception 'INVALID_ENTRY_DAYS'; end if;
  if (select count(*) from public.booking_days_off where tenant_id = p_tenant and to_day >= current_date - 1) >= 500 then raise exception 'TOO_MANY_DAYS_OFF'; end if;
  insert into public.booking_days_off (tenant_id, user_id, from_day, to_day, reason, created_by) values (p_tenant, p_user, p_from, p_to, left(trim(coalesce(p_reason, '')), 120), auth.uid());
  return (select count(*) from public.appointments where tenant_id = p_tenant and status = 'booked' and starts_at > now() and (p_user is null or host_id = p_user) and (starts_at at time zone 'Asia/Kolkata')::date between p_from and p_to);
end $$;
create function public.delete_days_off(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.booking_days_off;
begin
  select * into o from public.booking_days_off where id = p_id for update; if not found or not app.is_member(o.tenant_id) then raise exception 'NOT_FOUND'; end if;
  if o.user_id is not distinct from auth.uid() then perform app.require_crm(o.tenant_id, null, 'leads.edit'); else perform app.require_crm(o.tenant_id, null, 'leads.manage'); end if;
  delete from public.booking_days_off where id = o.id;
end $$;

/* The appointment, locked, if this person may change it. */
create function app.open_visit(p_visit uuid) returns public.appointments language plpgsql security definer set search_path = '' as $$
declare v public.appointments; l public.leads; v_tenant uuid;
begin
  select tenant_id into v_tenant from public.appointments where id = p_visit; if not found or not app.is_member(v_tenant) then raise exception 'NOT_FOUND'; end if;
  perform app.lock_visits(v_tenant); select * into v from public.appointments where id = p_visit for update; if not found then raise exception 'NOT_FOUND'; end if;
  select * into l from public.leads where id = v.lead_id;
  if not (v.brand_id = any (app.lead_brands(true)) or ((l.assigned_to is not distinct from auth.uid() or v.host_id is not distinct from auth.uid()) and v.brand_id = any (app.lead_brands(false)))) then raise exception 'NOT_FOUND'; end if;
  perform app.require_crm(v.tenant_id, v.brand_id, 'leads.edit'); return v;
end $$;
create function app.check_visit_time(p_start timestamptz, p_minutes int) returns void language plpgsql set search_path = '' as $$
begin
  if p_start is null or p_start < now() - interval '5 minutes' or p_start > now() + interval '1 year' or p_minutes is null or p_minutes not between 5 and 480 then raise exception 'INVALID_VISIT_TIME'; end if;
end $$;
create function public.create_appointment(p_lead uuid, p_title text, p_start timestamptz, p_minutes int, p_host uuid, p_place_kind text, p_place text, p_note text, p_tell boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare l public.leads; v public.appointments; v_tenant uuid;
begin
  select tenant_id into v_tenant from public.leads where id = p_lead; if not found or not app.is_member(v_tenant) then raise exception 'NOT_FOUND'; end if;
  perform app.lock_visits(v_tenant); l := app.open_lead(p_lead, 'leads.edit'); perform app.require_crm(l.tenant_id, l.brand_id, 'leads.edit');
  if (select kind from public.lead_stages where id = l.stage_id) <> 'open' then raise exception 'LEAD_CLOSED'; end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'VISIT_TITLE'; end if; perform app.check_visit_time(p_start, p_minutes);
  if p_host is null or not app.can_hold_lead(l.tenant_id, p_host, l.brand_id) then raise exception 'INVALID_ASSIGNEE'; end if;
  if app.host_busy(p_host, p_start, p_start + make_interval(mins => p_minutes), null) then raise exception 'HOST_BUSY'; end if;
  if (select count(*) from public.appointments where lead_id = l.id and status = 'booked' and starts_at > now()) >= 20 then raise exception 'TOO_MANY_VISITS'; end if;
  insert into public.appointments (tenant_id, brand_id, lead_id, host_id, title, starts_at, ends_at, place_kind, place, note, name, phone, email, tell_customer, created_by)
    values (l.tenant_id, l.brand_id, l.id, p_host, trim(p_title), p_start, p_start + make_interval(mins => p_minutes), p_place_kind, trim(coalesce(p_place, '')), trim(coalesce(p_note, '')), l.name, l.phone, l.email, coalesce(p_tell, false) and l.email <> '' and l.consent <> 'declined', auth.uid()) returning * into v;
  perform app.tell_visit(v, 'booked', 'team'); return v.id;
end $$;
create function public.move_appointment(p_visit uuid, p_start timestamptz, p_minutes int, p_host uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments := app.open_visit(p_visit); v_was uuid := v.host_id;
begin
  if v.status <> 'booked' or v.starts_at <= now() then raise exception 'VISIT_CLOSED'; end if; perform app.check_visit_time(p_start, p_minutes);
  if p_host is null or not app.can_hold_lead(v.tenant_id, p_host, v.brand_id) then raise exception 'INVALID_ASSIGNEE'; end if;
  if app.host_busy(p_host, p_start, p_start + make_interval(mins => p_minutes), v.id) then raise exception 'HOST_BUSY'; end if;
  if p_start = v.starts_at then
    -- Only who takes it, or how long it is. The customer needn't hear about that.
    update public.appointments set ends_at = p_start + make_interval(mins => p_minutes), host_id = p_host, host_reminded_at = case when p_host = host_id then host_reminded_at end where id = v.id returning * into v;
    if p_host is distinct from v_was then v.tell_customer := false; v.note := ''; perform app.tell_visit(v, 'given', 'team'); end if;
  else
    update public.appointments set starts_at = p_start, ends_at = p_start + make_interval(mins => p_minutes), host_id = p_host, set_at = now(), reminded_at = null, host_reminded_at = null where id = v.id returning * into v;
    perform app.tell_visit(v, 'moved', 'team');
  end if;
end $$;
create function public.cancel_appointment(p_visit uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments := app.open_visit(p_visit);
begin
  if v.status <> 'booked' or v.starts_at <= now() then raise exception 'VISIT_CLOSED'; end if;
  update public.appointments set status = 'cancelled', cancelled_by = 'team', cancel_reason = left(trim(coalesce(p_reason, '')), 300) where id = v.id returning * into v;
  perform app.tell_visit(v, 'cancelled', 'team');
end $$;
/* Whether they came. It can be put right later. */
create function public.finish_appointment(p_visit uuid, p_came boolean, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments := app.open_visit(p_visit); l public.leads; v_to text := case when p_came then 'came' else 'missed' end;
begin
  if v.status = 'cancelled' or p_came is null then raise exception 'VISIT_CLOSED'; end if; if v.starts_at > now() then raise exception 'VISIT_TOO_EARLY'; end if; if v.status = v_to then return; end if;
  update public.appointments set status = v_to where id = v.id; select * into l from public.leads where id = v.lead_id;
  if p_came then update public.leads set last_contact_at = greatest(last_contact_at, v.starts_at) where id = l.id; end if;
  perform app.log_lead(l, case when p_came then 'meeting' else 'appointment' end, p_note, jsonb_build_object('event', v_to, 'title', v.title, 'at', v.starts_at, 'by', 'team'));
end $$;

-- What a customer does. Only our server calls these, after its own checks on how often and by whom.

create function app.booking_open(g public.booking_pages) returns boolean language sql stable security definer set search_path = '' as $$
  select g.is_open and (select status from public.brands where id = g.brand_id) = 'active' and coalesce((select e.can_consume from app.resolve_entitlements(g.tenant_id) e where e.feature_key = 'leads'), false)
    and app.feature_access(g.tenant_id, 'module.crm') and (select release_status from public.features where key = 'module.crm') <> 'in_development'
$$;
/* A page and the free times of seven days. Without a day it starts at the first free one. With an appointment's token, its own time counts as free. */
create function public.get_booking_page(p_token text, p_from date, p_visit text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g public.booking_pages; b public.brands; v_company text; v_open boolean; v_today date := (now() at time zone 'Asia/Kolkata')::date; v_last date; v_from date; v_days jsonb := '[]'; v_times jsonb; v_except uuid; d date;
begin
  select * into g from public.booking_pages where token = p_token; if not found then return null; end if;
  select * into b from public.brands where id = g.brand_id; select name into v_company from public.tenants where id = g.tenant_id; v_open := app.booking_open(g); v_last := v_today + g.days_ahead;
  if p_visit is not null then select id into v_except from public.appointments where token = p_visit and page_id = g.id; end if;
  if v_open then
    v_from := least(greatest(p_from, v_today), v_last);
    if p_from is null then
      v_from := null;
      for i in 0 .. g.days_ahead loop if exists (select 1 from app.free_times(g, v_today + i, v_except)) then v_from := v_today + i; exit; end if; end loop;
    end if;
    if v_from is not null then
      for d in select generate_series(v_from, least(v_from + 6, v_last), interval '1 day')::date loop
        select jsonb_agg(t.starts_at order by t.starts_at) into v_times from app.free_times(g, d, v_except) t;
        if v_times is not null then v_days := v_days || jsonb_build_object('day', d, 'times', v_times); end if;
      end loop;
    end if;
  end if;
  return jsonb_build_object('open', v_open, 'title', g.title, 'intro', g.intro, 'minutes', g.minutes, 'place_kind', g.place_kind, 'place', g.place, 'brand', b.name, 'company', v_company, 'website', b.website, 'color', b.primary_color,
    'from', v_from, 'today', v_today, 'last', v_last, 'days', v_days);
end $$;
create function public.book_appointment(p_token text, p_start timestamptz, p_lead jsonb, p_note text, p_consent text, p_utm jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare g public.booking_pages; l public.leads; x public.appointments; v jsonb; v_id uuid; v_hosts uuid[]; v_host uuid; v_utm jsonb; s public.lead_stages; o public.lead_stages; v_meta jsonb;
begin
  select * into g from public.booking_pages where token = p_token; if not found or not app.booking_open(g) then raise exception 'BOOKING_CLOSED'; end if;
  if coalesce(trim(p_consent), '') = '' then raise exception 'CONSENT_REQUIRED'; end if;
  select coalesce(jsonb_object_agg(key, left(value #>> '{}', 120)), '{}') into v_utm from jsonb_each(coalesce(p_utm, '{}')) where key in ('utm_source','utm_medium','utm_campaign','utm_content','utm_term') and value #>> '{}' <> '';
  v := app.clean_lead(p_lead || jsonb_build_object('value_minor', null, 'interest', '', 'campaign', coalesce(v_utm ->> 'utm_campaign', ''), 'ad_set', '', 'ad', coalesce(v_utm ->> 'utm_content', '')));
  perform app.lock_visits(g.tenant_id); perform app.lock_leads(g.tenant_id);
  select hosts into v_hosts from app.free_times(g, (p_start at time zone 'Asia/Kolkata')::date, null) where starts_at = p_start; if not found then raise exception 'TIME_TAKEN'; end if;
  v_id := app.same_lead(g.tenant_id, g.brand_id, v ->> 'phone_key', v ->> 'email'); if v_id is not null then select * into l from public.leads where id = v_id for update; end if;
  if v_id is not null and (select count(*) from public.appointments where lead_id = v_id and status = 'booked' and starts_at > now()) >= 3 then raise exception 'TOO_MANY_BOOKINGS'; end if;
  -- Whoever already looks after them, if they're free. Otherwise the person with the fewest appointments ahead.
  select u into v_host from unnest(v_hosts) u left join lateral (select count(*) n, max(a.created_at) latest from public.appointments a where a.host_id = u and a.status = 'booked' and a.starts_at > now()) c on true
    order by (u is not distinct from l.assigned_to) desc, c.n, c.latest nulls first, u limit 1;
  v_meta := jsonb_build_object('form', g.title, 'booking', true, 'utm', v_utm, 'consent', left(p_consent, 500));
  if v_id is not null then
    -- As with enquiry forms: only gaps are filled, and "asked not to be contacted" stays.
    update public.leads set email = case when email = '' then v ->> 'email' else email end, city = case when city = '' then v ->> 'city' else city end, assigned_to = coalesce(assigned_to, v_host),
      consent = case when consent = 'declined' then consent else 'granted' end, consent_at = case when consent = 'declined' then consent_at else now() end where id = v_id returning * into l;
    perform app.log_lead(l, 'enquiry', '', v_meta || jsonb_build_object('name', v ->> 'name'));
  else
    l := app.insert_lead(g.tenant_id, g.brand_id, v, 'form', 'granted', v_host, null, v_utm); perform app.count_leads(g.tenant_id, 1, 'lead:' || l.id);
    perform app.log_lead(l, 'created', '', v_meta || jsonb_build_object('source', 'form')); perform app.audit(g.tenant_id, 'lead.received', 'lead', l.id::text, jsonb_build_object('booking_page', g.id));
  end if;
  insert into public.appointments (tenant_id, brand_id, lead_id, page_id, host_id, title, starts_at, ends_at, place_kind, place, note, name, phone, email, tell_customer)
    values (g.tenant_id, g.brand_id, l.id, g.id, v_host, g.title, p_start, p_start + make_interval(mins => g.minutes), g.place_kind, g.place, left(trim(coalesce(p_note, '')), 1000), v ->> 'name', v ->> 'phone', v ->> 'email', v ->> 'email' <> '') returning * into x;
  perform app.tell_visit(x, 'booked', 'customer');
  -- Forward only, and never out of won or lost.
  if g.stage_id is not null then
    select * into s from public.lead_stages where id = l.stage_id; select * into o from public.lead_stages where id = g.stage_id;
    if s.kind = 'open' and o.kind = 'open' and o.sort_order > s.sort_order then
      update public.leads set stage_id = o.id, stage_changed_at = now() where id = l.id returning * into l; perform app.log_lead(l, 'stage', null, jsonb_build_object('from', s.name, 'to', o.name));
    end if;
  end if;
  return x.token;
end $$;
/* What the holder of an appointment's link sees. It doesn't say whose it is. */
create function public.get_visit(p_visit text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'status', a.status, 'cancelled_by', a.cancelled_by, 'title', a.title, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'place_kind', a.place_kind, 'place', a.place, 'email', a.tell_customer and a.email <> '', 'brand', b.name, 'company', t.name, 'website', b.website, 'color', b.primary_color,
    'can_cancel', a.status = 'booked' and a.starts_at > now(), 'page', case when a.status = 'booked' and a.starts_at > now() and g.id is not null and app.booking_open(g) then g.token end)
  from public.appointments a join public.brands b on b.id = a.brand_id join public.tenants t on t.id = a.tenant_id left join public.booking_pages g on g.id = a.page_id where a.token = p_visit
$$;
/* Cancels without a time, moves with one. */
create function public.change_visit(p_visit text, p_start timestamptz, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments; g public.booking_pages; v_hosts uuid[]; v_tenant uuid;
begin
  select tenant_id into v_tenant from public.appointments where token = p_visit; if not found then raise exception 'NOT_FOUND'; end if;
  perform app.lock_visits(v_tenant); select * into v from public.appointments where token = p_visit for update; if not found then raise exception 'NOT_FOUND'; end if;
  if v.status <> 'booked' or v.starts_at <= now() then raise exception 'VISIT_CLOSED'; end if;
  if p_start is null then
    update public.appointments set status = 'cancelled', cancelled_by = 'customer', cancel_reason = left(trim(coalesce(p_reason, '')), 300) where id = v.id returning * into v; perform app.tell_visit(v, 'cancelled', 'customer'); return;
  end if;
  select * into g from public.booking_pages where id = v.page_id; if not found or not app.booking_open(g) then raise exception 'BOOKING_CLOSED'; end if; if p_start = v.starts_at then return; end if;
  select hosts into v_hosts from app.free_times(g, (p_start at time zone 'Asia/Kolkata')::date, v.id) where starts_at = p_start; if not found then raise exception 'TIME_TAKEN'; end if;
  update public.appointments set starts_at = p_start, ends_at = p_start + make_interval(mins => g.minutes), host_id = case when host_id = any (v_hosts) then host_id else v_hosts[1] end, set_at = now(), reminded_at = null, host_reminded_at = null where id = v.id returning * into v;
  perform app.tell_visit(v, 'moved', 'customer');
end $$;

/* The customer hears a day before, if they booked earlier than that. Whoever takes it hears an hour before. */
create function public.run_appointment_reminders() returns int language plpgsql security definer set search_path = '' as $$
declare v public.appointments; n int := 0;
begin
  for v in select a.* from public.appointments a join public.tenants t on t.id = a.tenant_id and t.status = 'active' where a.status = 'booked' and a.reminded_at is null and a.tell_customer and a.email <> '' and a.starts_at between now() + interval '2 hours' and now() + interval '24 hours' and a.set_at < a.starts_at - interval '26 hours' order by a.starts_at limit 500 for update of a skip locked loop
    update public.appointments set reminded_at = now() where id = v.id;
    perform app.enqueue_email('booking:' || v.id || ':reminder:' || extract(epoch from v.starts_at)::bigint, v.email, 'booking_reminder', jsonb_build_object('brand', (select name from public.brands where id = v.brand_id), 'title', v.title, 'at', v.starts_at, 'place_kind', v.place_kind, 'place', v.place, 'visit', v.token, 'lead', v.lead_id)); n := n + 1;
  end loop;
  for v in select a.* from public.appointments a join public.tenants t on t.id = a.tenant_id and t.status = 'active' where a.status = 'booked' and a.host_reminded_at is null and a.host_id is not null and a.starts_at between now() and now() + interval '1 hour' order by a.starts_at limit 500 for update of a skip locked loop
    update public.appointments set host_reminded_at = now() where id = v.id;
    perform app.notify(v.tenant_id, v.host_id, 'visit', 'visit_soon', 'visit-soon:' || v.id || ':' || v.host_id || ':' || extract(epoch from v.starts_at)::bigint, jsonb_build_object('name', v.name, 'visit', v.id, 'title', v.title, 'at', v.starts_at, 'lead', v.lead_id), null, v.lead_id); n := n + 1;
  end loop;
  return n;
end $$;

-- Automations can start from an appointment.
create or replace function app.on_lead_activity() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.automations; l public.leads; v_trigger text := case when new.kind in ('appointment','meeting') then 'visit_' || (new.meta ->> 'event') when new.kind = 'created' then 'lead_created' when new.kind = 'enquiry' then 'lead_enquiry' else 'lead_stage' end;
begin
  if new.meta ? 'automation' or new.meta ? 'imported' or not exists (select 1 from public.automations where tenant_id = new.tenant_id and is_on) then return null; end if;
  select * into l from public.leads where id = new.lead_id; if not found then return null; end if;
  for a in select x.* from public.automations x join public.automation_versions v on v.id = x.live_version_id where x.tenant_id = new.tenant_id and x.is_on and v.trigger = v_trigger
      and (v_trigger <> 'lead_stage' or v.config ->> 'stage' = '' or v.config ->> 'stage' = l.stage_id::text) order by x.created_at loop
    begin
      perform app.start_run(a, new.lead_id, 'activity:' || new.id);
    exception when others then raise warning 'automation % could not start: % %', a.id, sqlstate, sqlerrm; end;
  end loop;
  return null;
end $$;
drop trigger lead_activities_automate on public.lead_activities;
create constraint trigger lead_activities_automate after insert on public.lead_activities deferrable initially deferred for each row when (new.kind in ('created','enquiry','stage','appointment') or (new.kind = 'meeting' and new.meta ? 'event')) execute function app.on_lead_activity();
do $$
declare v text := replace(pg_get_functiondef('app.clean_trigger(uuid,text,jsonb)'::regprocedure), chr(13), ''); a text := 'when ''lead_created'', ''lead_enquiry'' then'; b text := 'when ''lead_created'', ''lead_enquiry'', ''visit_booked'', ''visit_came'', ''visit_missed'', ''visit_cancelled'' then';
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then raise exception 'clean_trigger is not as expected'; end if; execute replace(v, a, b);
end $$;

revoke all on function app.lock_visits(uuid), app.host_busy(uuid, timestamptz, timestamptz, uuid), app.free_times(public.booking_pages, date, uuid), app.tell_visit(public.appointments, text, text), app.open_visit(uuid), app.check_visit_time(timestamptz, int), app.booking_open(public.booking_pages) from public, anon, authenticated;
revoke all on function public.save_booking_page(uuid, uuid, uuid, jsonb, uuid[]), public.delete_booking_page(uuid), public.add_days_off(uuid, uuid, date, date, text), public.delete_days_off(uuid), public.create_appointment(uuid, text, timestamptz, int, uuid, text, text, text, boolean), public.move_appointment(uuid, timestamptz, int, uuid), public.cancel_appointment(uuid, text), public.finish_appointment(uuid, boolean, text) from public, anon;
grant execute on function public.save_booking_page(uuid, uuid, uuid, jsonb, uuid[]), public.delete_booking_page(uuid), public.add_days_off(uuid, uuid, date, date, text), public.delete_days_off(uuid), public.create_appointment(uuid, text, timestamptz, int, uuid, text, text, text, boolean), public.move_appointment(uuid, timestamptz, int, uuid), public.cancel_appointment(uuid, text), public.finish_appointment(uuid, boolean, text) to authenticated;
revoke all on function public.get_booking_page(text, date, text), public.book_appointment(text, timestamptz, jsonb, text, text, jsonb), public.get_visit(text), public.change_visit(text, timestamptz, text), public.run_appointment_reminders() from public, anon, authenticated;
grant execute on function public.get_booking_page(text, date, text), public.book_appointment(text, timestamptz, jsonb, text, text, jsonb), public.get_visit(text), public.change_visit(text, timestamptz, text), public.run_appointment_reminders() to service_role;
