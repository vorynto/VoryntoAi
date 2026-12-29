-- Automations: "when this happens, do these steps in order". Everything runs in the database.
-- Each step acts with the rights of whoever turned the automation on, checked again every time. Automations never set off other automations.

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid,                          -- null: every brand
  name text not null check (length(name) between 1 and 120),
  trigger text not null check (trigger in ('lead_created','lead_enquiry','lead_stage','lead_waiting','schedule')),
  config jsonb not null default '{}',
  steps jsonb not null default '[]',      -- the draft. What runs is the live version.
  version int not null default 1,
  live_version_id uuid,
  is_on boolean not null default false,
  turned_on_by uuid references public.profiles (id) on delete set null,
  turned_on_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index automations_live_idx on public.automations (tenant_id) where is_on;
create trigger automations_touch before update on public.automations for each row execute function app.touch_updated_at();
create trigger automations_lock_tenant before update on public.automations for each row execute function app.lock_tenant_id();

create table public.automation_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  automation_id uuid not null,
  number int not null,
  brand_id uuid,
  trigger text not null,
  config jsonb not null,
  steps jsonb not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (automation_id, number),
  foreign key (tenant_id, automation_id) references public.automations (tenant_id, id) on delete cascade
);
alter table public.automations add foreign key (live_version_id) references public.automation_versions (id);

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  automation_id uuid not null,
  version_id uuid not null references public.automation_versions (id) on delete cascade,
  lead_id uuid,
  event_key text not null,                -- one run per event, however often the event is reported
  status text not null default 'running' check (status in ('running','waiting','done','stopped','failed')),
  step int not null default 0,            -- steps finished so far
  resume_at timestamptz,
  log jsonb not null default '[]',        -- what each step did, without personal details
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (automation_id, event_key),
  foreign key (tenant_id, automation_id) references public.automations (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index automation_runs_list_idx on public.automation_runs (automation_id, started_at desc);
create index automation_runs_due_idx on public.automation_runs (resume_at) where status = 'waiting';
create index automation_runs_lead_idx on public.automation_runs (tenant_id, lead_id) where lead_id is not null;

-- ---------------------------------------------------------------- checking what people build
create function app.automation_text(p jsonb, p_key text, p_max int, p_n int, p_required boolean) returns text language plpgsql immutable set search_path = '' as $$
declare v text := trim(coalesce(p ->> p_key, ''));
begin
  if length(v) > p_max or (p_required and v = '') then raise exception 'AUTOMATION_STEP:%:text', p_n; end if;
  return v;
end $$;
create function app.automation_int(p jsonb, p_key text, p_min int, p_max int, p_n int) returns int language plpgsql immutable set search_path = '' as $$
declare v text := coalesce(p ->> p_key, '');
begin
  if v !~ '^\d{1,7}$' or v::int not between p_min and p_max then raise exception 'AUTOMATION_STEP:%:number', p_n; end if;
  return v::int;
end $$;
/* A person in this workspace, or one of the special words this step allows. */
create function app.automation_person(p_tenant uuid, p jsonb, p_words text[], p_n int) returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := coalesce(p ->> 'to', '');
begin
  if v = any (p_words) or exists (select 1 from public.tenant_memberships where tenant_id = p_tenant and user_id::text = v and status = 'active') then return v; end if;
  raise exception 'AUTOMATION_STEP:%:person', p_n;
end $$;

/* Keeps only what each step needs, and refuses what could not run. Schedules have no lead, so only tasks, messages and waits fit them. */
create function app.clean_steps(p_tenant uuid, p_trigger text, p_steps jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; n int := 0; v jsonb := '[]'; k text; o jsonb; f text; op text; x text;
begin
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) not between 1 and 20 then raise exception 'AUTOMATION_STEPS'; end if;
  for s in select value from jsonb_array_elements(p_steps) loop
    n := n + 1; k := coalesce(s ->> 'type', '');
    if p_trigger = 'schedule' and k not in ('task','notify','wait') then raise exception 'AUTOMATION_STEP:%:no_lead', n; end if;
    case k
      when 'only_if' then
        f := coalesce(s ->> 'field', ''); op := coalesce(s ->> 'op', ''); x := app.automation_text(s, 'value', 200, n, f not in ('owner','contacted'));
        if f in ('source','consent','stage') and op not in ('is','is_not') or f in ('city','interest','campaign') and op not in ('is','is_not','contains') or f = 'value' and (op not in ('at_least','below') or x !~ '^\d{1,15}$')
           or f in ('owner','contacted') and op not in ('yes','no') or f not in ('source','consent','stage','city','interest','campaign','value','owner','contacted')
           or f = 'source' and x not in ('form','phone','whatsapp','walk_in','referral','website','social','meta_ads','google_ads','event','other') or f = 'consent' and x not in ('unknown','granted','declined')
           or f = 'stage' and not exists (select 1 from public.lead_stages where tenant_id = p_tenant and id::text = x) then raise exception 'AUTOMATION_STEP:%:condition', n; end if;
        o := jsonb_build_object('field', f, 'op', op, 'value', x);
      when 'wait' then o := jsonb_build_object('minutes', app.automation_int(s, 'minutes', 5, 86400, n));
      when 'assign' then o := jsonb_build_object('to', app.automation_person(p_tenant, s, array['rotation'], n), 'unowned', coalesce((s ->> 'unowned')::boolean, false));
      when 'stage' then
        if not exists (select 1 from public.lead_stages where tenant_id = p_tenant and id::text = s ->> 'stage') then raise exception 'AUTOMATION_STEP:%:stage', n; end if;
        o := jsonb_build_object('stage', s ->> 'stage');
      when 'follow_up' then o := jsonb_build_object('minutes', app.automation_int(s, 'minutes', 5, 525600, n), 'text', app.automation_text(s, 'text', 300, n, false));
      when 'note' then o := jsonb_build_object('text', app.automation_text(s, 'text', 2000, n, true));
      when 'task' then
        if coalesce(s ->> 'priority', '') not in ('low','normal','high') then raise exception 'AUTOMATION_STEP:%:text', n; end if;
        o := jsonb_build_object('text', app.automation_text(s, 'text', 160, n, true), 'to', app.automation_person(p_tenant, s, case when p_trigger = 'schedule' then array[''] else array['','owner'] end, n), 'days', app.automation_int(s, 'days', 0, 365, n), 'priority', s ->> 'priority');
      when 'notify' then o := jsonb_build_object('text', app.automation_text(s, 'text', 300, n, true), 'to', app.automation_person(p_tenant, s, case when p_trigger = 'schedule' then '{}'::text[] else array['owner'] end, n));
      else raise exception 'AUTOMATION_STEP:%:type', n;
    end case;
    v := v || (o || jsonb_build_object('type', k));
  end loop;
  if (v -> -1 ->> 'type') in ('wait','only_if') then raise exception 'AUTOMATION_STEP:%:last', n; end if;
  return v;
end $$;
create function app.clean_trigger(p_tenant uuid, p_trigger text, p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v int[];
begin
  case p_trigger
    when 'lead_created', 'lead_enquiry' then return '{}';
    when 'lead_stage' then
      if coalesce(p ->> 'stage', '') <> '' and not exists (select 1 from public.lead_stages where tenant_id = p_tenant and id::text = p ->> 'stage') then raise exception 'AUTOMATION_TRIGGER'; end if;
      return jsonb_build_object('stage', coalesce(p ->> 'stage', ''));
    when 'lead_waiting' then
      if coalesce(p ->> 'hours', '') !~ '^\d{1,3}$' or (p ->> 'hours')::int not between 1 and 720 then raise exception 'AUTOMATION_TRIGGER'; end if;
      return jsonb_build_object('hours', (p ->> 'hours')::int);
    when 'schedule' then
      if jsonb_typeof(p -> 'days') is distinct from 'array' or coalesce(p ->> 'time', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or exists (select 1 from jsonb_array_elements_text(p -> 'days') d where d !~ '^[1-7]$') then raise exception 'AUTOMATION_TRIGGER'; end if;
      select array_agg(distinct d::int order by d::int) into v from jsonb_array_elements_text(p -> 'days') d;
      if v is null then raise exception 'AUTOMATION_TRIGGER'; end if;
      return jsonb_build_object('days', v, 'time', p ->> 'time');
    else raise exception 'AUTOMATION_TRIGGER';
  end case;
end $$;
create function app.step_permission(p_type text) returns text language sql immutable set search_path = '' as $$
  select case p_type when 'assign' then 'leads.manage' when 'stage' then 'leads.edit' when 'follow_up' then 'leads.edit' when 'note' then 'leads.edit' when 'only_if' then 'leads.view_all' when 'task' then 'tasks.edit' else 'automations.manage' end
$$;

-- ---------------------------------------------------------------- running
create function app.lead_matches(l public.leads, s jsonb) returns boolean language sql stable security definer set search_path = '' as $$
  select case s ->> 'field'
    when 'owner' then (l.assigned_to is not null) = (s ->> 'op' = 'yes')
    when 'contacted' then (l.last_contact_at is not null) = (s ->> 'op' = 'yes')
    when 'value' then case s ->> 'op' when 'at_least' then coalesce(l.value_minor, 0) >= (s ->> 'value')::bigint else coalesce(l.value_minor, 0) < (s ->> 'value')::bigint end
    else (select case s ->> 'op' when 'is' then v = lower(s ->> 'value') when 'is_not' then v <> lower(s ->> 'value') else strpos(v, lower(s ->> 'value')) > 0 end
          from (select lower(case s ->> 'field' when 'source' then l.source when 'consent' then l.consent when 'stage' then l.stage_id::text when 'city' then l.city when 'interest' then l.interest when 'campaign' then l.campaign end) v) x) end
$$;

/* Does one step, or with p_dry only says what it would do. Returns {result, ...}. */
create function app.do_step(a public.automations, v public.automation_versions, p_lead uuid, s jsonb, p_run uuid, n int, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.leads; st public.lead_stages; v_from text; v_brand uuid := v.brand_id; k text := s ->> 'type'; u uuid; act bigint; m jsonb := jsonb_build_object('automation', a.name); v_at timestamptz;
begin
  if p_lead is not null then select * into l from public.leads where id = p_lead for update; if not found then raise exception 'NOT_FOUND'; end if; v_brand := l.brand_id; end if;
  if not app.user_has_permission(a.turned_on_by, a.tenant_id, app.step_permission(k)) or not app.user_in_brand(a.tenant_id, a.turned_on_by, v_brand) then raise exception 'AUTOMATION_OWNER'; end if;
  if p_lead is not null and k <> 'notify' and not app.feature_access(a.tenant_id, 'module.crm') then raise exception 'FEATURE_LOCKED:module.crm'; end if;
  case k
    when 'only_if' then return jsonb_build_object('result', case when app.lead_matches(l, s) then 'ok' else 'stop' end);
    when 'wait' then return jsonb_build_object('result', 'wait');
    when 'assign' then
      if (s ->> 'unowned')::boolean and l.assigned_to is not null then return '{"result":"skip","why":"has_owner"}'; end if;
      if s ->> 'to' = 'rotation' then
        if p_dry then return case when exists (select 1 from public.lead_rotation r where r.tenant_id = a.tenant_id and app.can_hold_lead(a.tenant_id, r.user_id, l.brand_id)) then '{"result":"ok"}'::jsonb else '{"result":"skip","why":"no_rotation"}' end; end if;
        u := app.next_in_rotation(a.tenant_id, l.brand_id); if u is null then return '{"result":"skip","why":"no_rotation"}'; end if;
      else u := (s ->> 'to')::uuid; if not app.can_hold_lead(a.tenant_id, u, l.brand_id) then raise exception 'INVALID_ASSIGNEE'; end if; end if;
      if u is not distinct from l.assigned_to then return '{"result":"skip","why":"same"}'; end if;
      if not p_dry then
        update public.leads set assigned_to = u, reminded_at = null where id = l.id;
        act := app.log_lead(l, 'assigned', '', m || jsonb_build_object('from', l.assigned_to, 'to', u)); perform app.notify_lead(l, u, 'lead_new', 'lead-new:' || act);
      end if;
      return jsonb_build_object('result', 'ok', 'to', u);
    when 'stage' then
      select * into st from public.lead_stages where tenant_id = a.tenant_id and id::text = s ->> 'stage'; if not found then raise exception 'AUTOMATION_STAGE'; end if;
      if st.id = l.stage_id then return '{"result":"skip","why":"same"}'; end if;
      if not p_dry then
        select name into v_from from public.lead_stages where id = l.stage_id;
        update public.leads set stage_id = st.id, stage_changed_at = now(), lost_reason = case when st.kind = 'lost' then left(a.name, 300) else '' end,
          follow_up_at = case when st.kind = 'open' then follow_up_at end, follow_up_note = case when st.kind = 'open' then follow_up_note else '' end where id = l.id;
        perform app.log_lead(l, 'stage', '', m || jsonb_build_object('from', v_from, 'to', st.name));
      end if;
      return jsonb_build_object('result', 'ok', 'stage', st.name);
    when 'follow_up' then
      if (select kind from public.lead_stages where id = l.stage_id) <> 'open' then return '{"result":"skip","why":"closed"}'; end if;
      v_at := date_trunc('minute', now()) + make_interval(mins => (s ->> 'minutes')::int);
      if not p_dry then
        update public.leads set follow_up_at = v_at, follow_up_note = s ->> 'text', reminded_at = null where id = l.id;
        perform app.log_lead(l, 'follow_up', s ->> 'text', m || jsonb_build_object('at', v_at));
      end if;
      return jsonb_build_object('result', 'ok', 'at', v_at);
    when 'note' then if not p_dry then perform app.log_lead(l, 'note', s ->> 'text', m); end if; return '{"result":"ok"}';
    when 'task' then
      u := case s ->> 'to' when 'owner' then l.assigned_to when '' then null else (s ->> 'to')::uuid end;
      if u is not null and not app.user_in_brand(a.tenant_id, u, v_brand) then raise exception 'INVALID_TASK_ASSIGNEE'; end if;
      if not p_dry then perform app.insert_task(a.tenant_id, v_brand, s ->> 'text', '', s ->> 'priority', (now() at time zone 'Asia/Kolkata')::date + (s ->> 'days')::int, 'none', u, p_lead, 'automation'); end if;
      return jsonb_build_object('result', 'ok', 'to', u);
    when 'notify' then
      u := case s ->> 'to' when 'owner' then l.assigned_to else (s ->> 'to')::uuid end; if u is null then return '{"result":"skip","why":"no_owner"}'; end if;
      if not app.user_in_brand(a.tenant_id, u, v_brand) then raise exception 'INVALID_TASK_ASSIGNEE'; end if;
      if not p_dry then perform app.notify(a.tenant_id, u, 'automation', 'automation_message', 'automation:' || p_run || ':' || n, jsonb_build_object('message', s ->> 'text', 'automation', a.name) || case when p_lead is null then '{}'::jsonb else jsonb_build_object('name', l.name, 'lead', l.id) end, 'automation_message', p_lead); end if;
      return jsonb_build_object('result', 'ok', 'to', u);
  end case;
end $$;

/* Carries a run on until it ends or has to wait. A step that fails undoes only itself, and stops the run. */
create function app.advance_run(p_run uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.automation_runs; a public.automations; v public.automation_versions; s jsonb; o jsonb; v_claims text := current_setting('request.jwt.claims', true); v_sub text := current_setting('request.jwt.claim.sub', true); v_end text; n int;
begin
  select * into r from public.automation_runs where id = p_run and status in ('running','waiting') for update; if not found then return; end if;
  select * into a from public.automations where id = r.automation_id; select * into v from public.automation_versions where id = r.version_id;
  n := r.step;
  -- What happens from here is the automation's doing, not the person's whose click set it off.
  perform set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
  while v_end is null and n < jsonb_array_length(v.steps) loop
    s := v.steps -> n; n := n + 1;
    begin
      if app.subscription_access(a.tenant_id) <> 'ok' or not app.feature_access(a.tenant_id, 'module.automation') or (select status from public.tenants where id = a.tenant_id) <> 'active' then raise exception 'FEATURE_LOCKED:module.automation'; end if;
      o := app.do_step(a, v, r.lead_id, s, r.id, n, false);
    exception when others then
      o := jsonb_build_object('result', 'failed', 'why', case when sqlstate in ('P0001','P0002') then left(sqlerrm, 200) else 'INTERNAL' end);
      if sqlstate not in ('P0001','P0002') then raise warning 'automation run % step %: % %', r.id, n, sqlstate, sqlerrm; end if;
    end;
    r.log := r.log || (o || jsonb_build_object('type', s ->> 'type', 'at', clock_timestamp()));
    v_end := case o ->> 'result' when 'wait' then 'waiting' when 'stop' then 'stopped' when 'failed' then 'failed' end;
  end loop;
  v_end := coalesce(v_end, 'done');
  update public.automation_runs set status = v_end, step = n, log = r.log, resume_at = case when v_end = 'waiting' then now() + make_interval(mins => (s ->> 'minutes')::int) end, finished_at = case when v_end <> 'waiting' then clock_timestamp() end where id = r.id;
  if v_end = 'failed' then
    perform app.notify(a.tenant_id, coalesce(a.turned_on_by, a.created_by), 'automation', 'automation_failed', 'automation-failed:' || a.id || ':' || current_date, jsonb_build_object('automation', a.name, 'id', a.id), 'automation_failed', null);
  end if;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true), set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
end $$;

/* Starts one run for one event. Conditions at the very start are looked at first, so leads that don't fit cost nothing. */
create function app.start_run(a public.automations, p_lead uuid, p_event text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.automation_versions; l public.leads; s jsonb; q jsonb; v_id uuid;
begin
  select * into v from public.automation_versions where id = a.live_version_id;
  if p_lead is not null then
    select * into l from public.leads where id = p_lead; if not found or (v.brand_id is not null and v.brand_id <> l.brand_id) then return; end if;
    for s in select value from jsonb_array_elements(v.steps) loop exit when s ->> 'type' <> 'only_if'; if not app.lead_matches(l, s) then return; end if; end loop;
  end if;
  insert into public.automation_runs (tenant_id, automation_id, version_id, lead_id, event_key) values (a.tenant_id, a.id, v.id, p_lead, p_event) on conflict do nothing returning id into v_id;
  if v_id is null then return; end if;
  q := public.reserve_usage(a.tenant_id, 'automation_runs', 1, 'automation:' || v_id, 3600);
  if not (q ->> 'ok')::boolean then
    update public.automation_runs set status = 'failed', finished_at = now(), log = jsonb_build_array(jsonb_build_object('type', 'start', 'result', 'failed', 'why', case when q ->> 'reason' = 'limit_reached' then 'LIMIT_REACHED:automation_runs' else 'FEATURE_LOCKED:automation_runs' end, 'at', now())) where id = v_id;
    perform app.notify(a.tenant_id, coalesce(a.turned_on_by, a.created_by), 'automation', 'automation_failed', 'automation-failed:' || a.id || ':' || current_date, jsonb_build_object('automation', a.name, 'id', a.id), 'automation_failed', null);
    return;
  end if;
  perform public.consume_usage((q ->> 'reservation_id')::uuid, null);
  perform app.advance_run(v_id);
end $$;

/* The lead's own history is the event. It fires when everything else about the change is finished, and a fault here never undoes the lead. */
create function app.on_lead_activity() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.automations; l public.leads; v_trigger text := case new.kind when 'created' then 'lead_created' when 'enquiry' then 'lead_enquiry' else 'lead_stage' end;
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
create constraint trigger lead_activities_automate after insert on public.lead_activities deferrable initially deferred for each row when (new.kind in ('created','enquiry','stage')) execute function app.on_lead_activity();

/* Carries on after waits, and starts what depends on the clock. Run by the scheduler; safe to run twice at once. */
create function public.run_automations() returns int language plpgsql security definer set search_path = '' as $$
declare r record; a public.automations; n int := 0; v_now timestamp := now() at time zone 'Asia/Kolkata';
begin
  delete from public.automation_runs where id in (select id from public.automation_runs where finished_at < now() - interval '90 days' limit 5000);
  for r in select id from public.automation_runs where status = 'waiting' and resume_at <= now() order by resume_at limit 300 for update skip locked loop perform app.advance_run(r.id); n := n + 1; end loop;
  -- A missed time is made up for within two hours, not later.
  for a in select x.* from public.automations x join public.automation_versions v on v.id = x.live_version_id where x.is_on and v.trigger = 'schedule' and v.config -> 'days' @> to_jsonb(extract(isodow from v_now)::int)
      and v_now between v_now::date + (v.config ->> 'time')::time and v_now::date + (v.config ->> 'time')::time + interval '2 hours' and x.turned_on_at <= (v_now::date + (v.config ->> 'time')::time) at time zone 'Asia/Kolkata'
      and not exists (select 1 from public.automation_runs z where z.automation_id = x.id and z.event_key = 'day:' || v_now::date) limit 300 loop
    perform app.start_run(a, null, 'day:' || v_now::date); n := n + 1;
  end loop;
  -- Only leads that arrived after it was turned on, so turning it on never touches old ones.
  for r in select x.id as automation, l.id as lead from public.automations x join public.automation_versions v on v.id = x.live_version_id join public.leads l on l.tenant_id = x.tenant_id and (v.brand_id is null or l.brand_id = v.brand_id)
      join public.lead_stages s on s.id = l.stage_id and s.kind = 'open' where x.is_on and v.trigger = 'lead_waiting' and l.last_contact_at is null and l.created_at >= x.turned_on_at and l.created_at <= now() - make_interval(hours => (v.config ->> 'hours')::int)
      and l.created_at > now() - make_interval(hours => (v.config ->> 'hours')::int + 48) and not exists (select 1 from public.automation_runs z where z.automation_id = x.id and z.event_key = 'waiting:' || l.id) order by l.created_at limit 300 loop
    select * into a from public.automations where id = r.automation; perform app.start_run(a, r.lead, 'waiting:' || r.lead); n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- customer functions
create function app.require_automation(p_tenant uuid, p_brand uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'automations.manage', p_brand);
  if (select release_status from public.features where key = 'module.automation') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if p_brand is null then -- it would act on every brand
    if not exists (select 1 from public.tenant_memberships where tenant_id = p_tenant and user_id = auth.uid() and status = 'active' and (is_owner or all_brands)) then raise exception 'AUTOMATION_BRAND'; end if;
  elsif not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end $$;
create function app.open_automation(p_automation uuid) returns public.automations language plpgsql security definer set search_path = '' as $$
declare a public.automations;
begin
  select * into a from public.automations where id = p_automation for update;
  if not found or not app.is_member(a.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_automation(a.tenant_id, a.brand_id);
  return a;
end $$;

/* p_automation null: a new one, off. Saving never changes what is running: turning on does. */
create function public.save_automation(p_tenant uuid, p_automation uuid, p_version int, p_name text, p_brand uuid, p_trigger text, p_config jsonb, p_steps jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.automations; v_name text := trim(coalesce(p_name, '')); v_config jsonb; v_steps jsonb;
begin
  if p_automation is not null then
    a := app.open_automation(p_automation); if a.tenant_id <> p_tenant then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if a.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  end if;
  perform app.require_automation(p_tenant, p_brand);
  if length(v_name) not between 1 and 120 then raise exception 'AUTOMATION_NAME'; end if;
  v_config := app.clean_trigger(p_tenant, p_trigger, coalesce(p_config, '{}')); v_steps := app.clean_steps(p_tenant, p_trigger, p_steps);
  if p_automation is null then
    if (select count(*) from public.automations where tenant_id = p_tenant) >= 50 then raise exception 'TOO_MANY_AUTOMATIONS'; end if;
    insert into public.automations (tenant_id, brand_id, name, trigger, config, steps, created_by) values (p_tenant, p_brand, v_name, p_trigger, v_config, v_steps, auth.uid()) returning * into a;
  else update public.automations set brand_id = p_brand, name = v_name, trigger = p_trigger, config = v_config, steps = v_steps, version = version + 1 where id = a.id; end if;
  perform app.audit(p_tenant, case when p_automation is null then 'automation.created' else 'automation.changed' end, 'automation', a.id::text, jsonb_build_object('name', v_name));
  return a.id;
end $$;

/* Makes the draft the live version. It acts for the person who does this, so they need the rights for every step. */
create function public.turn_on_automation(p_automation uuid, p_version int) returns void language plpgsql security definer set search_path = '' as $$
declare a public.automations := app.open_automation(p_automation); s jsonb; v public.automation_versions; v_new uuid;
begin
  if a.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  perform app.clean_trigger(a.tenant_id, a.trigger, a.config), app.clean_steps(a.tenant_id, a.trigger, a.steps); -- a stage or person may have gone since it was saved
  for s in select value from jsonb_array_elements(a.steps) loop perform app.require_brand(a.tenant_id, app.step_permission(s ->> 'type'), a.brand_id); end loop;
  if a.trigger <> 'schedule' then perform app.require_brand(a.tenant_id, 'leads.view_all', a.brand_id); end if;
  select * into v from public.automation_versions where id = a.live_version_id;
  if a.is_on and (v.brand_id, v.trigger, v.config, v.steps) is not distinct from (a.brand_id, a.trigger, a.config, a.steps) and a.turned_on_by = auth.uid() then return; end if;
  if v.id is null or (v.brand_id, v.trigger, v.config, v.steps) is distinct from (a.brand_id, a.trigger, a.config, a.steps) then
    insert into public.automation_versions (tenant_id, automation_id, number, brand_id, trigger, config, steps, created_by)
      values (a.tenant_id, a.id, coalesce((select max(number) from public.automation_versions where automation_id = a.id), 0) + 1, a.brand_id, a.trigger, a.config, a.steps, auth.uid()) returning id into v_new;
  end if;
  update public.automations set live_version_id = coalesce(v_new, live_version_id), is_on = true, turned_on_by = auth.uid(), turned_on_at = case when is_on then turned_on_at else now() end where id = a.id;
  perform app.audit(a.tenant_id, 'automation.turned_on', 'automation', a.id::text, jsonb_build_object('name', a.name));
end $$;

/* Runs that were waiting stop too, so off really means off. */
create function public.turn_off_automation(p_automation uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.automations;
begin
  select * into a from public.automations where id = p_automation for update;
  if not found or not app.is_member(a.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  -- Stopping something needs only the permission. It stays possible when the plan has run out.
  if not app.has_permission(a.tenant_id, 'automations.manage') or (a.brand_id is not null and not app.can_access_brand(a.tenant_id, a.brand_id)) then raise exception 'FORBIDDEN:no_permission' using errcode = '42501'; end if;
  if not a.is_on then return; end if;
  update public.automations set is_on = false where id = a.id;
  update public.automation_runs set status = 'stopped', finished_at = now(), resume_at = null, log = log || jsonb_build_object('type', 'off', 'result', 'stop', 'at', now()) where automation_id = a.id and status = 'waiting';
  perform app.audit(a.tenant_id, 'automation.turned_off', 'automation', a.id::text, jsonb_build_object('name', a.name));
end $$;

/* Copies an earlier version into the draft. Nothing that is running changes until it is turned on again. */
create function public.restore_automation(p_automation uuid, p_from uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.automations := app.open_automation(p_automation); v public.automation_versions;
begin
  select * into v from public.automation_versions where id = p_from and automation_id = a.id; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_automation(a.tenant_id, v.brand_id);
  update public.automations set brand_id = v.brand_id, trigger = v.trigger, config = v.config, steps = v.steps, version = version + 1 where id = a.id;
end $$;
create function public.delete_automation(p_automation uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.automations := app.open_automation(p_automation);
begin
  update public.automations set live_version_id = null, is_on = false where id = a.id; delete from public.automations where id = a.id;
  perform app.audit(a.tenant_id, 'automation.deleted', 'automation', a.id::text, jsonb_build_object('name', a.name));
end $$;

/* Goes through the saved draft without doing anything, and says what each step would do. p_lead null only for schedules. */
create function public.test_automation(p_automation uuid, p_lead uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.automations := app.open_automation(p_automation); v public.automation_versions; s jsonb; o jsonb; v_log jsonb := '[]'; n int := 0; l public.leads;
begin
  if a.trigger <> 'schedule' then
    l := app.open_lead(p_lead, 'leads.edit'); if l.tenant_id <> a.tenant_id then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if a.brand_id is not null and a.brand_id <> l.brand_id then raise exception 'AUTOMATION_LEAD_BRAND'; end if;
  end if;
  a.turned_on_by := auth.uid(); v.brand_id := a.brand_id;
  for s in select value from jsonb_array_elements(a.steps) loop
    n := n + 1;
    begin o := app.do_step(a, v, l.id, s, null, n, true); exception when raise_exception or no_data_found then o := jsonb_build_object('result', 'failed', 'why', left(sqlerrm, 200)); end;
    v_log := v_log || (o || jsonb_build_object('type', s ->> 'type')); exit when o ->> 'result' in ('stop','failed');
  end loop;
  return v_log;
end $$;

-- A person's details may now be in other emails too, so all of theirs go.
create or replace function public.delete_lead(p_lead uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.manage');
begin
  delete from public.email_outbox where payload ->> 'lead' = l.id::text;
  delete from public.leads where id = l.id;
  perform app.audit(l.tenant_id, 'lead.deleted', 'lead', l.id::text, '{}');
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['automations','automation_versions','automation_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('automation_text','automation_int','automation_person','clean_steps','clean_trigger','step_permission','lead_matches','do_step','advance_run','start_run','on_lead_activity','require_automation','open_automation'))
       or (n.nspname = 'public' and p.proname in ('run_automations','save_automation','turn_on_automation','turn_off_automation','restore_automation','delete_automation','test_automation')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'run_automations' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy automations_read on public.automations for select to authenticated using (app.can(tenant_id, 'automations.manage', brand_id) or app.has_support_access(tenant_id));
create policy automation_versions_read on public.automation_versions for select to authenticated using (exists (select 1 from public.automations a where a.id = automation_id));
create policy automation_runs_read on public.automation_runs for select to authenticated using (exists (select 1 from public.automations a where a.id = automation_id));

update public.features set release_status = 'beta', description = 'Rules that act on your leads for you: share them out, plan follow-ups, create tasks and tell your team.' where key = 'module.automation';
