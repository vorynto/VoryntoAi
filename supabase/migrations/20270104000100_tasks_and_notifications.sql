-- Tasks for the team, and one place that decides who is told what, on the site and by email.

-- ---------------------------------------------------------------- notifications
create table public.notifications (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('lead','task','approval','post','billing','automation')), -- what people can turn on and off
  event text not null,                    -- the interface turns this and data into a sentence
  data jsonb not null default '{}',
  lead_id uuid references public.leads (id) on delete cascade, -- a deleted person disappears from here too
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_inbox_idx on public.notifications (user_id, tenant_id, id desc);
create index notifications_unread_idx on public.notifications (user_id, tenant_id) where read_at is null;
create index notifications_lead_idx on public.notifications (lead_id) where lead_id is not null;
create index notifications_age_idx on public.notifications (created_at);

-- Only choices that differ from the default (both on) are stored.
create table public.notification_settings (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('lead','task','approval','post','automation')), -- billing notices cannot be turned off
  in_app boolean not null,
  email boolean not null,
  primary key (tenant_id, user_id, kind)
);

/* Tells one person, the ways they chose. p_template null: never by email. Safe to call twice with the same key. */
create function app.notify(p_tenant uuid, p_user uuid, p_kind text, p_event text, p_dedupe text, p_data jsonb, p_template text, p_lead uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.notification_settings; v_email text; v_name text; v_slug text; v_company text;
begin
  select p.email, p.full_name, t.slug, t.name into v_email, v_name, v_slug, v_company from public.tenant_memberships m
    join public.profiles p on p.id = m.user_id join public.tenants t on t.id = m.tenant_id where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active';
  if not found then return; end if;
  select * into s from public.notification_settings where tenant_id = p_tenant and user_id = p_user and kind = p_kind;
  if coalesce(s.in_app, true) then
    insert into public.notifications (tenant_id, user_id, kind, event, data, lead_id, dedupe_key) values (p_tenant, p_user, p_kind, p_event, p_data, p_lead, p_dedupe) on conflict do nothing;
  end if;
  if p_template is not null and coalesce(s.email, true) then
    perform app.enqueue_email(p_dedupe, v_email, p_template, jsonb_build_object('name', v_name, 'company', v_company, 'slug', v_slug) || p_data);
  end if;
end $$;

-- What already sent an email now goes through the same door. Keys and email contents stay as they were.
create or replace function app.notify_lead(l public.leads, p_user uuid, p_template text, p_dedupe text) returns void language sql security definer set search_path = '' as $$
  select app.notify(l.tenant_id, p_user, 'lead', p_template, p_dedupe, jsonb_build_object('name', l.name, 'lead', l.id, 'note', l.follow_up_note), p_template, l.id)
$$;
create or replace function app.email_owners(p_tenant uuid, p_dedupe text, p_template text, p_payload jsonb default '{}') returns void language sql security definer set search_path = '' as $$
  select app.notify(p_tenant, m.user_id, 'billing', p_template, p_dedupe || ':' || m.user_id, p_payload, p_template, null)
  from public.tenant_memberships m where m.tenant_id = p_tenant and m.is_owner and m.status = 'active'
$$;
create or replace function public.run_post_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select p.* from public.social_posts p
             join public.tenants t on t.id = p.tenant_id and t.status = 'active'
             join public.tenant_memberships m on m.tenant_id = p.tenant_id and m.user_id = p.scheduled_by and m.status = 'active'
           where p.status = 'approved' and p.reminded_at is null and p.scheduled_at <= now() and p.scheduled_at > now() - interval '1 day'
           order by p.scheduled_at limit 500 for update of p skip locked loop
    update public.social_posts set reminded_at = now() where id = r.id;
    if app.feature_access(r.tenant_id, 'module.social') then
      perform app.notify(r.tenant_id, r.scheduled_by, 'post', 'post_due', 'post-due:' || r.id || ':' || extract(epoch from r.scheduled_at)::bigint, jsonb_build_object('title', r.title, 'post', r.id), 'post_due', null);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create function app.user_in_brand(p_tenant uuid, p_user uuid, p_brand uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_memberships m where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active'
    and (p_brand is null or m.is_owner or m.all_brands or exists (select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = p_brand)))
$$;

create function app.notify_approval() returns trigger language plpgsql security definer set search_path = '' as $$
declare v jsonb := jsonb_build_object('title', new.title, 'type', new.entity_type, 'entity', new.entity_id);
begin
  if tg_op = 'INSERT' then
    perform app.notify(new.tenant_id, m.user_id, 'approval', 'approval_requested', 'approval:' || new.id, v, 'approval_requested', null) from public.tenant_memberships m
      where m.tenant_id = new.tenant_id and m.status = 'active' and m.user_id is distinct from new.requested_by
        and app.user_has_permission(m.user_id, new.tenant_id, 'approvals.decide') and app.user_in_brand(new.tenant_id, m.user_id, new.brand_id);
  elsif new.status in ('approved','rejected') and old.status = 'pending' and new.requested_by is distinct from new.decided_by and new.requested_by is not null then
    perform app.notify(new.tenant_id, new.requested_by, 'approval', 'approval_decided', 'approval-done:' || new.id, v || jsonb_build_object('approved', new.status = 'approved', 'note', new.decision_note), 'approval_decided', null);
  end if;
  return null;
end $$;
create trigger approvals_notify after insert or update of status on public.approvals for each row execute function app.notify_approval();

/* p_notification null: all of them in this workspace. */
create function public.mark_notifications_read(p_tenant uuid, p_notification bigint) returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = (select auth.uid()) and tenant_id = p_tenant and read_at is null and (p_notification is null or id = p_notification)
$$;
create function public.save_notification_settings(p_tenant uuid, p_settings jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  insert into public.notification_settings (tenant_id, user_id, kind, in_app, email)
    select p_tenant, auth.uid(), x.kind, coalesce(x.in_app, false), coalesce(x.email, false) from jsonb_to_recordset(p_settings) x(kind text, in_app boolean, email boolean)
    on conflict (tenant_id, user_id, kind) do update set in_app = excluded.in_app, email = excluded.email;
end $$;

/* Fix: with no owner, the old check came out as neither yes nor no, and let someone limited to their own leads change an unassigned one if they had its id. */
create or replace function app.open_lead(p_lead uuid, p_permission text) returns public.leads language plpgsql security definer set search_path = '' as $$
declare l public.leads;
begin
  select * into l from public.leads where id = p_lead for update;
  if not found or not app.is_member(l.tenant_id)
     or not (l.brand_id = any (app.lead_brands(true)) or (l.assigned_to is not distinct from auth.uid() and l.brand_id = any (app.lead_brands(false)))) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(l.tenant_id, p_permission, l.brand_id);
  return l;
end $$;

-- ---------------------------------------------------------------- tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid,                          -- null: for the whole company
  title text not null check (length(title) between 1 and 160),
  details text not null default '' check (length(details) <= 4000),
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  due_day date,
  repeats text not null default 'none' check (repeats in ('none','daily','weekly','monthly')),
  assigned_to uuid references public.profiles (id) on delete set null,
  lead_id uuid,
  made_by text not null default 'user' check (made_by in ('user','automation')),
  created_by uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  reminded_at timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (repeats = 'none' or due_day is not null),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete set null (lead_id)
);
create index tasks_open_idx on public.tasks (tenant_id, status, due_day);
create index tasks_assigned_idx on public.tasks (assigned_to, tenant_id) where status <> 'done';
create index tasks_lead_idx on public.tasks (tenant_id, lead_id) where lead_id is not null;
create index tasks_due_idx on public.tasks (due_day) where status <> 'done' and reminded_at is null;
create trigger tasks_touch before update on public.tasks for each row execute function app.touch_updated_at();
create trigger tasks_lock_tenant before update on public.tasks for each row execute function app.lock_tenant_id();

create table public.task_activities (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  task_id uuid not null,
  kind text not null check (kind in ('created','comment','status','assigned','edited')),
  body text not null default '' check (length(body) <= 2000),
  meta jsonb not null default '{}',
  actor_user_id uuid references public.profiles (id) on delete set null, -- null: an automation or the system
  created_at timestamptz not null default now(),
  foreign key (tenant_id, task_id) references public.tasks (tenant_id, id) on delete cascade
);
create index task_activities_task_idx on public.task_activities (task_id, id desc);

insert into public.permissions (key, module, description, feature_key, sort_order) values
  ('tasks.view', 'Tasks', 'See the team’s tasks, not only their own', null, 17), ('tasks.edit', 'Tasks', 'Create, assign, change and delete tasks', null, 18);
update public.role_templates set permissions = permissions || case when key = 'viewer' then array['tasks.view'] else array['tasks.view','tasks.edit'] end;
insert into public.role_permissions (tenant_id, role_id, permission_key)
  select r.tenant_id, r.id, p from public.roles r join public.role_templates t on t.key = r.key cross join unnest(t.permissions) p where r.is_system and p in ('tasks.view','tasks.edit') on conflict do nothing;

/* Brands whose tasks the caller may read, plus the workspace's own id for tasks that belong to no brand. Evaluated once per query. */
create function app.task_scopes() returns uuid[] language sql stable security definer set search_path = '' as $$
  with mine as (select m.* from public.tenant_memberships m where m.user_id = (select auth.uid()) and m.status = 'active'
    and (m.is_owner or exists (select 1 from public.role_permissions p where p.role_id = m.role_id and p.permission_key = 'tasks.view')))
  select coalesce(array_agg(x), '{}') from (
    select tenant_id x from mine
    union all select b.id from public.brands b join mine m on m.tenant_id = b.tenant_id and (m.is_owner or m.all_brands or exists (select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = b.id))
    union all select t.x from public.support_access_grants g cross join lateral (select g.tenant_id x union all select b.id from public.brands b where b.tenant_id = g.tenant_id) t
      where g.user_id = (select auth.uid()) and app.has_support_access(g.tenant_id)) y
$$;

create function app.require_tasks(p_tenant uuid, p_brand uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'tasks.edit', p_brand);
  if app.subscription_access(p_tenant) <> 'ok' then raise exception 'FEATURE_LOCKED:tasks'; end if;
end $$;
/* Locks a task the caller may see. Changing it needs the permission; people without it can still work on their own (p_own). */
create function app.open_task(p_task uuid, p_own boolean) returns public.tasks language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found or not app.is_member(t.tenant_id) or not (coalesce(t.brand_id, t.tenant_id) = any (app.task_scopes()) or t.assigned_to is not distinct from auth.uid()) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_own and t.assigned_to = auth.uid() then
    if app.subscription_access(t.tenant_id) <> 'ok' or (select status from public.tenants where id = t.tenant_id) <> 'active' then raise exception 'FEATURE_LOCKED:tasks'; end if;
  else perform app.require_tasks(t.tenant_id, t.brand_id); end if;
  return t;
end $$;
create function app.log_task(t public.tasks, p_kind text, p_body text, p_meta jsonb) returns bigint language sql security definer set search_path = '' as $$
  insert into public.task_activities (tenant_id, task_id, kind, body, meta, actor_user_id) values (t.tenant_id, t.id, p_kind, p_body, p_meta, auth.uid()) returning id
$$;
create function app.notify_task(t public.tasks, p_user uuid, p_event text, p_dedupe text, p_template text) returns void language sql security definer set search_path = '' as $$
  select app.notify(t.tenant_id, p_user, 'task', p_event, p_dedupe, jsonb_build_object('title', t.title, 'task', t.id, 'due', t.due_day), p_template, null)
$$;

/* Used by people and by automations. The caller has already been checked. */
create function app.insert_task(p_tenant uuid, p_brand uuid, p_title text, p_details text, p_priority text, p_due date, p_repeats text, p_assign_to uuid, p_lead uuid, p_made_by text) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  if (select count(*) from public.tasks where tenant_id = p_tenant and status <> 'done') >= 5000 then raise exception 'TOO_MANY_TASKS'; end if;
  insert into public.tasks (tenant_id, brand_id, title, details, priority, due_day, repeats, assigned_to, lead_id, made_by, created_by)
    values (p_tenant, p_brand, p_title, p_details, p_priority, p_due, p_repeats, p_assign_to, p_lead, p_made_by, auth.uid()) returning * into t;
  perform app.log_task(t, 'created', '', '{}');
  if p_assign_to is distinct from auth.uid() and p_assign_to is not null then perform app.notify_task(t, p_assign_to, 'task_assigned', 'task:' || t.id || ':' || p_assign_to, 'task_assigned'); end if;
  return t;
end $$;

/* p_task null: a new task. With p_lead, the task joins that lead's brand. */
create function public.save_task(p_tenant uuid, p_task uuid, p_version int, p_brand uuid, p_title text, p_details text, p_priority text, p_due date, p_repeats text, p_assign_to uuid, p_lead uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tasks; l public.leads; v_brand uuid := p_brand; v_title text := trim(coalesce(p_title, '')); v_details text := trim(coalesce(p_details, '')); a bigint;
begin
  if p_task is not null then
    t := app.open_task(p_task, false);
    if t.tenant_id <> p_tenant then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if t.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  elsif p_lead is not null then
    l := app.open_lead(p_lead, 'leads.edit'); if l.tenant_id <> p_tenant then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; v_brand := l.brand_id;
  end if;
  perform app.require_tasks(p_tenant, v_brand);
  if v_brand is not null and not exists (select 1 from public.brands where id = v_brand and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if length(v_title) not between 1 and 160 then raise exception 'TASK_TITLE_REQUIRED'; end if;
  if p_repeats is distinct from 'none' and p_due is null then raise exception 'TASK_DUE_REQUIRED'; end if;
  if p_due is distinct from t.due_day and p_due not between current_date - 366 and current_date + 1830 then raise exception 'INVALID_TASK_DUE'; end if;
  if p_assign_to is not null and p_assign_to is distinct from t.assigned_to and not app.user_in_brand(p_tenant, p_assign_to, v_brand) then raise exception 'INVALID_TASK_ASSIGNEE'; end if;
  if p_task is null then
    t := app.insert_task(p_tenant, v_brand, v_title, v_details, p_priority, p_due, p_repeats, p_assign_to, p_lead, 'user');
    perform app.audit(p_tenant, 'task.created', 'task', t.id::text, '{}');
    return t.id;
  end if;
  if t.lead_id is not null then v_brand := t.brand_id; end if; -- it stays with its lead
  if (t.title, t.details, t.priority, t.due_day, t.repeats, t.brand_id) is distinct from (v_title, v_details, p_priority, p_due, p_repeats, v_brand) then perform app.log_task(t, 'edited', '', '{}'); end if;
  if t.assigned_to is distinct from p_assign_to then a := app.log_task(t, 'assigned', '', jsonb_build_object('to', p_assign_to)); end if;
  update public.tasks set title = v_title, details = v_details, priority = p_priority, due_day = p_due, repeats = p_repeats, brand_id = v_brand, assigned_to = p_assign_to, version = version + 1,
    reminded_at = case when t.due_day is distinct from p_due or t.assigned_to is distinct from p_assign_to then null else reminded_at end where id = t.id returning * into t;
  if a is not null and p_assign_to is distinct from auth.uid() and p_assign_to is not null and t.status <> 'done' then perform app.notify_task(t, p_assign_to, 'task_assigned', 'task:' || t.id || ':' || a, 'task_assigned'); end if;
  return t.id;
end $$;

/* Finishing a repeating task makes the next one. The finished one stops repeating, so ticking it twice cannot make two. */
create function public.set_task_status(p_task uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, true); v_next date; v_step interval; v_today date := (now() at time zone 'Asia/Kolkata')::date; k int := 1; a bigint;
begin
  if p_status is null or p_status not in ('todo','doing','done') then raise exception 'INVALID_TASK'; end if;
  if p_status = t.status then return; end if;
  a := app.log_task(t, 'status', '', jsonb_build_object('from', t.status, 'to', p_status));
  update public.tasks set status = p_status, completed_at = case when p_status = 'done' then now() end, repeats = case when p_status = 'done' then 'none' else repeats end where id = t.id;
  if p_status = 'done' and t.repeats <> 'none' then
    v_step := case t.repeats when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end;
    v_next := (t.due_day + v_step)::date;
    while v_next <= v_today loop k := k + 1; v_next := (t.due_day + v_step * k)::date; end loop; -- counted from the first day, so the 31st stays the 31st
    perform app.insert_task(t.tenant_id, t.brand_id, t.title, t.details, t.priority, v_next, t.repeats, t.assigned_to, t.lead_id, t.made_by);
  end if;
  if p_status = 'done' and t.created_by is distinct from auth.uid() and t.made_by = 'user' and t.created_by is not null then perform app.notify_task(t, t.created_by, 'task_done', 'task-done:' || a, null); end if;
end $$;

create function public.comment_on_task(p_task uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, true); v text := left(trim(coalesce(p_body, '')), 2000); a bigint;
begin
  if v = '' then raise exception 'COMMENT_REQUIRED'; end if;
  if (select count(*) from public.task_activities where task_id = t.id) >= 1000 then raise exception 'INVALID_TASK'; end if;
  a := app.log_task(t, 'comment', v, '{}');
  perform app.notify_task(t, u, 'task_comment', 'task-comment:' || a, null) from (select distinct x from unnest(array[t.assigned_to, t.created_by]) x) y(u) where u is not null and u <> auth.uid()
    and (u = t.assigned_to or app.user_in_brand(t.tenant_id, u, t.brand_id));
end $$;

create function public.delete_task(p_task uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, false);
begin
  delete from public.notifications where tenant_id = t.tenant_id and kind = 'task' and data ->> 'task' = t.id::text;
  delete from public.tasks where id = t.id;
  perform app.audit(t.tenant_id, 'task.deleted', 'task', t.id::text, '{}');
end $$;

/* Tells people about tasks due today, from 8 in the morning, and clears out old notifications. Run by the scheduler; safe to run twice at once. */
create function public.run_task_reminders() returns int language plpgsql security definer set search_path = '' as $$
declare t public.tasks; n int := 0; v_now timestamp := now() at time zone 'Asia/Kolkata';
begin
  delete from public.notifications where id in (select id from public.notifications where created_at < now() - interval '90 days' limit 5000);
  if v_now::time < time '08:00' then return 0; end if;
  for t in select x.* from public.tasks x join public.tenants c on c.id = x.tenant_id and c.status = 'active'
           where x.status <> 'done' and x.reminded_at is null and x.assigned_to is not null and x.due_day between v_now::date - 1 and v_now::date order by x.due_day limit 500 for update of x skip locked loop
    update public.tasks set reminded_at = now() where id = t.id;
    if app.subscription_access(t.tenant_id) = 'ok' then perform app.notify_task(t, t.assigned_to, 'task_due', 'task-due:' || t.id || ':' || t.assigned_to || ':' || t.due_day, 'task_due'); n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['notifications','notification_settings','tasks','task_activities'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('notify','user_in_brand','notify_approval','task_scopes','require_tasks','open_task','log_task','notify_task','insert_task'))
       or (n.nspname = 'public' and p.proname in ('mark_notifications_read','save_notification_settings','save_task','set_task_status','comment_on_task','delete_task','run_task_reminders')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'run_task_reminders' or f.proname = 'task_scopes' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
-- Notifications are personal: not even support staff read them.
create policy notifications_read on public.notifications for select to authenticated using (user_id = (select auth.uid()) and app.is_member(tenant_id));
create policy notification_settings_read on public.notification_settings for select to authenticated using (user_id = (select auth.uid()) and app.is_member(tenant_id));
create policy tasks_read on public.tasks for select to authenticated using (coalesce(brand_id, tenant_id) = any ((select app.task_scopes())::uuid[]) or (assigned_to = (select auth.uid()) and app.is_member(tenant_id)));
create policy task_activities_read on public.task_activities for select to authenticated using (exists (select 1 from public.tasks t where t.id = task_id));
