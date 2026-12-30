-- Customer support: tickets between a company and Vorynto's own staff, and the help centre.
-- A ticket is written to staff, so staff who handle support can read it without opening the workspace. Nothing else in the workspace opens with it.

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001) unique, -- what people quote on the phone
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  subject text not null check (length(subject) between 1 and 160),
  category text not null check (category in ('question','problem','billing','account','idea')),
  priority text not null check (priority in ('low','normal','urgent')),
  status text not null default 'open' check (status in ('open','waiting','solved','closed')), -- waiting: for the customer
  has_priority boolean not null default false, -- the plan had priority support when it was opened
  created_by uuid references public.profiles (id) on delete set null,
  assigned_to uuid references public.profiles (id) on delete set null,
  reply_due_at timestamptz,               -- our own target. Null while nobody is waiting for us
  overdue_told_at timestamptz,
  first_replied_at timestamptz,
  late_replies int not null default 0,
  replies int not null default 0,
  solved_at timestamptz,
  rating text check (rating in ('good','bad')),
  rating_note text not null default '' check (length(rating_note) <= 1000),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create index support_tickets_tenant_idx on public.support_tickets (tenant_id, last_message_at desc);
create index support_tickets_queue_idx on public.support_tickets (status, reply_due_at);
create index support_tickets_mine_idx on public.support_tickets (assigned_to) where status in ('open','waiting');
create trigger support_tickets_touch before update on public.support_tickets for each row execute function app.touch_updated_at();
create trigger support_tickets_lock_tenant before update on public.support_tickets for each row execute function app.lock_tenant_id();

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  ticket_id uuid not null,
  kind text not null check (kind in ('customer','staff','note','event')), -- note: only staff see it
  body text not null default '' check (length(body) <= 8000),
  meta jsonb not null default '{}',
  author_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  unique (tenant_id, id),
  foreign key (tenant_id, ticket_id) references public.support_tickets (tenant_id, id) on delete cascade
);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

create table public.support_files (
  id uuid primary key,
  tenant_id uuid not null,
  message_id uuid not null,
  name text not null check (length(name) between 1 and 160),
  mime text not null check (mime in ('image/jpeg','image/png','application/pdf')),
  bytes int not null check (bytes between 1 and 10485760),
  storage_path text generated always as (tenant_id::text || '/' || id::text) stored,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, message_id) references public.support_messages (tenant_id, id) on delete cascade
);
create index support_files_message_idx on public.support_files (message_id);
-- Private bucket with no policies: only the server reads and writes it, after checking the support_files row.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-files', 'support-files', false, 10485760, array['image/png','image/jpeg','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.help_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 80),
  section text not null check (section in ('start','guides','billing','account')),
  title text not null check (length(title) between 1 and 160),
  summary text not null default '' check (length(summary) <= 300),
  body text not null default '' check (length(body) <= 20000), -- plain text: blank line between paragraphs, "## " headings, "- " lists, "1. " steps
  is_published boolean not null default false,
  sort_order int not null default 100,
  version int not null default 1,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger help_articles_touch before update on public.help_articles for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- who
insert into public.permissions (key, module, description, feature_key, sort_order) values ('support.view', 'Support', 'See every support ticket from the company, not only their own', null, 19);
update public.role_templates set permissions = permissions || array['support.view'] where 'team.view' = any (permissions) and 'team.manage' = any (permissions);
insert into public.role_permissions (tenant_id, role_id, permission_key)
  select r.tenant_id, r.id, 'support.view' from public.roles r join public.role_templates t on t.key = r.key where r.is_system and 'support.view' = any (t.permissions) on conflict do nothing;
insert into public.platform_role_permissions (role, permission) values ('platform_admin','support.manage'), ('support_executive','support.manage'), ('platform_admin','help.manage'), ('support_executive','help.manage'), ('content_admin','help.manage');
insert into public.platform_settings (key, value, is_public) values ('support', '{"hours":24,"urgent_hours":8,"priority_hours":8,"priority_urgent_hours":2}', false);

create function app.sees_ticket(p_tenant uuid, p_author uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_member(p_tenant) and (p_author is not distinct from (select auth.uid()) or app.has_permission(p_tenant, 'support.view'))
$$;
create function app.is_support_staff(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_staff s where s.user_id = p_user and (s.role = 'super_admin' or exists (select 1 from public.platform_role_permissions p where p.role = s.role and p.permission = 'support.manage')))
$$;
/* When we mean to answer by. Hours on the clock, day and night. */
create function app.reply_target(p_urgent boolean, p_priority boolean) returns timestamptz language sql stable security definer set search_path = '' as $$
  select now() + make_interval(hours => app.setting('support', case when p_priority then case when p_urgent then 'priority_urgent_hours' else 'priority_hours' end else case when p_urgent then 'urgent_hours' else 'hours' end end)::int)
$$;
/* Emails whoever handles the ticket, or everyone in support while nobody does. */
create function app.email_support(t public.support_tickets, p_template text, p_dedupe text) returns void language sql security definer set search_path = '' as $$
  select app.enqueue_email(p_dedupe || ':' || p.id, p.email, p_template, jsonb_build_object('ticket', t.id, 'number', t.number, 'subject', t.subject, 'company', c.name, 'urgent', t.priority = 'urgent'))
  from public.platform_staff s join public.profiles p on p.id = s.user_id join public.tenants c on c.id = t.tenant_id
  where app.is_support_staff(s.user_id) and (t.assigned_to is null or not app.is_support_staff(t.assigned_to) or s.user_id = t.assigned_to)
$$;
create function app.add_support_message(t public.support_tickets, p_kind text, p_body text, p_meta jsonb) returns uuid language sql security definer set search_path = '' as $$
  insert into public.support_messages (tenant_id, ticket_id, kind, body, meta, author_user_id) values (t.tenant_id, t.id, p_kind, p_body, p_meta, auth.uid()) returning id
$$;
create function app.check_message(p_body text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare v text := trim(coalesce(p_body, ''));
begin
  if v = '' then raise exception 'SUPPORT_MESSAGE_REQUIRED'; end if;
  if length(v) > 8000 then raise exception 'SUPPORT_MESSAGE_LONG'; end if;
  if not public.check_rate_limit('support:' || auth.uid(), 40, 3600) then raise exception 'SUPPORT_TOO_MANY'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- customers
/* Anyone in the workspace, also while it is suspended or unpaid: that is when people need help most. */
create function public.open_ticket(p_tenant uuid, p_subject text, p_category text, p_priority text, p_body text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets; v_subject text := trim(coalesce(p_subject, '')); v_body text; v_priority boolean; m uuid;
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  if length(v_subject) not between 1 and 160 then raise exception 'SUPPORT_SUBJECT_REQUIRED'; end if;
  v_body := app.check_message(p_body);
  if (select count(*) from public.support_tickets where tenant_id = p_tenant and status in ('open','waiting')) >= 50 then raise exception 'TOO_MANY_TICKETS'; end if;
  v_priority := app.feature_access(p_tenant, 'priority_support');
  insert into public.support_tickets (tenant_id, subject, category, priority, has_priority, created_by, reply_due_at)
    values (p_tenant, v_subject, p_category, p_priority, coalesce(v_priority, false), auth.uid(), app.reply_target(p_priority = 'urgent', coalesce(v_priority, false))) returning * into t;
  m := app.add_support_message(t, 'customer', v_body, '{}');
  perform app.email_support(t, 'support_ticket', 'support:' || m);
  perform app.audit(p_tenant, 'support.opened', 'support_ticket', t.id::text, jsonb_build_object('number', t.number));
  return jsonb_build_object('id', t.id, 'message', m);
end $$;

create function app.open_my_ticket(p_ticket uuid) returns public.support_tickets language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets;
begin
  select * into t from public.support_tickets where id = p_ticket for update;
  if not found or not app.sees_ticket(t.tenant_id, t.created_by) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return t;
end $$;
/* Writing on a solved ticket opens it again. A closed one stays closed. */
create function public.reply_to_ticket(p_ticket uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := app.open_my_ticket(p_ticket); m uuid; v text;
begin
  if t.status = 'closed' then raise exception 'TICKET_CLOSED'; end if;
  v := app.check_message(p_body); m := app.add_support_message(t, 'customer', v, '{}');
  -- A second message does not move the target: the wait began with the first.
  update public.support_tickets set status = 'open', solved_at = null, last_message_at = now(), overdue_told_at = case when reply_due_at is null then null else overdue_told_at end,
    reply_due_at = coalesce(reply_due_at, app.reply_target(t.priority = 'urgent', t.has_priority)) where id = t.id;
  perform app.email_support(t, 'support_message', 'support:' || m);
  return m;
end $$;
create function public.solve_ticket(p_ticket uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := app.open_my_ticket(p_ticket);
begin
  if t.status in ('solved','closed') then return; end if;
  perform app.add_support_message(t, 'event', '', '{"status":"solved","by":"customer"}');
  update public.support_tickets set status = 'solved', solved_at = now(), reply_due_at = null where id = t.id;
end $$;
create function public.rate_ticket(p_ticket uuid, p_rating text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := app.open_my_ticket(p_ticket);
begin
  if t.created_by is distinct from auth.uid() then raise exception 'FORBIDDEN:not_yours' using errcode = '42501'; end if;
  if t.status not in ('solved','closed') or t.replies = 0 or p_rating is null then raise exception 'TICKET_NOT_RATEABLE'; end if;
  update public.support_tickets set rating = p_rating, rating_note = left(trim(coalesce(p_note, '')), 1000) where id = t.id;
end $$;
/* The file is stored already, under this id. Only for a message you have just written. */
create function public.add_support_file(p_id uuid, p_message uuid, p_name text, p_mime text, p_bytes int) returns void language plpgsql security definer set search_path = '' as $$
declare m public.support_messages;
begin
  select * into m from public.support_messages where id = p_message for update;
  if not found or m.author_user_id is distinct from auth.uid() or m.kind = 'event' or m.created_at < now() - interval '15 minutes'
     or not (app.is_member(m.tenant_id) or app.platform_can('support.manage')) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if (select count(*) from public.support_files where message_id = m.id) >= 3 then raise exception 'SUPPORT_TOO_MANY_FILES'; end if;
  insert into public.support_files (id, tenant_id, message_id, name, mime, bytes) values (p_id, m.tenant_id, m.id, coalesce(nullif(left(trim(p_name), 160), ''), 'file'), p_mime, p_bytes);
end $$;

-- ---------------------------------------------------------------- staff
create function app.open_support_ticket(p_ticket uuid) returns public.support_tickets language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets;
begin
  perform app.require_platform('support.manage');
  select * into t from public.support_tickets where id = p_ticket for update; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return t;
end $$;
/* p_then: 'note' keeps it between staff, 'waiting' asks the customer something, 'solved' answers it, 'open' means there is more to come from us. */
create function public.admin_reply_ticket(p_ticket uuid, p_body text, p_then text) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := app.open_support_ticket(p_ticket); m uuid; v text;
begin
  if p_then is null or p_then not in ('note','waiting','solved','open') then raise exception 'INVALID_TICKET'; end if;
  v := app.check_message(p_body);
  if p_then = 'note' then return app.add_support_message(t, 'note', v, '{}'); end if;
  if t.status = 'closed' then raise exception 'TICKET_CLOSED'; end if;
  m := app.add_support_message(t, 'staff', v, case when p_then = 'solved' then '{"status":"solved"}'::jsonb else '{}' end);
  update public.support_tickets set status = p_then, last_message_at = now(), assigned_to = coalesce(assigned_to, auth.uid()), first_replied_at = coalesce(first_replied_at, now()), replies = replies + 1,
    late_replies = late_replies + case when reply_due_at < now() then 1 else 0 end, overdue_told_at = null, solved_at = case when p_then = 'solved' then now() end,
    reply_due_at = case when p_then = 'open' then app.reply_target(t.priority = 'urgent', t.has_priority) end where id = t.id;
  -- Everyone from the company who wrote on it hears back.
  perform app.notify(t.tenant_id, w.u, 'support', 'support_' || case when p_then = 'solved' then 'solved' else 'reply' end, 'support-reply:' || m || ':' || w.u, jsonb_build_object('ticket', t.id, 'number', t.number, 'subject', t.subject), 'support_' || case when p_then = 'solved' then 'solved' else 'reply' end, null)
    from (select distinct author_user_id u from public.support_messages where ticket_id = t.id and kind = 'customer' and author_user_id is not null) w;
  return m;
end $$;
create function public.admin_update_ticket(p_ticket uuid, p_status text, p_priority text, p_category text, p_assigned_to uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := app.open_support_ticket(p_ticket); v_waiting boolean;
begin
  if p_status is null or p_priority is null or p_category is null then raise exception 'INVALID_TICKET'; end if;
  if p_assigned_to is not null and p_assigned_to is distinct from t.assigned_to and not app.is_support_staff(p_assigned_to) then raise exception 'INVALID_SUPPORT_ASSIGNEE'; end if;
  if p_status is distinct from t.status then perform app.add_support_message(t, 'event', '', jsonb_build_object('status', p_status, 'by', 'staff')); end if;
  if p_assigned_to is distinct from t.assigned_to then perform app.add_support_message(t, 'note', '', jsonb_build_object('assigned_to', p_assigned_to)); end if;
  if (p_priority, p_category) is distinct from (t.priority, t.category) then perform app.add_support_message(t, 'note', '', jsonb_build_object('priority', p_priority, 'category', p_category)); end if;
  v_waiting := p_status = 'open';
  update public.support_tickets set status = p_status, priority = p_priority, category = p_category, assigned_to = p_assigned_to,
    solved_at = case when p_status in ('solved','closed') then coalesce(solved_at, now()) end,
    reply_due_at = case when not v_waiting then null when reply_due_at is null or p_priority <> t.priority then app.reply_target(p_priority = 'urgent', has_priority) else reply_due_at end,
    overdue_told_at = case when v_waiting and p_priority = t.priority then overdue_told_at end where id = t.id returning * into t;
  if p_assigned_to is not null and p_assigned_to <> auth.uid() and p_status in ('open','waiting') then perform app.email_support(t, 'support_assigned', 'support-assigned:' || t.id || ':' || extract(epoch from now())::bigint); end if;
end $$;
create function public.admin_support_summary() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('support.manage');
  return (select jsonb_build_object('open', count(*) filter (where status = 'open'), 'waiting', count(*) filter (where status = 'waiting'), 'late', count(*) filter (where status = 'open' and reply_due_at < now()), 'unassigned', count(*) filter (where status = 'open' and assigned_to is null),
    'first_reply_minutes', round(extract(epoch from percentile_cont(0.5) within group (order by first_replied_at - created_at) filter (where first_replied_at > now() - interval '30 days')) / 60),
    'replies', coalesce(sum(replies) filter (where last_message_at > now() - interval '30 days'), 0), 'late_replies', coalesce(sum(late_replies) filter (where last_message_at > now() - interval '30 days'), 0),
    'good', count(*) filter (where rating = 'good' and solved_at > now() - interval '30 days'), 'bad', count(*) filter (where rating = 'bad' and solved_at > now() - interval '30 days')) from public.support_tickets);
end $$;
/* Who a ticket can be given to. */
create function public.admin_support_team() returns table (id uuid, name text) language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('support.manage');
  return query select p.id, coalesce(nullif(p.full_name, ''), p.email) from public.platform_staff s join public.profiles p on p.id = s.user_id where app.is_support_staff(s.user_id) order by 2;
end $$;
/* Closes what was solved a week ago, and tells us once about each reply that is late. Run by the scheduler; safe to run twice at once. */
create function public.run_support() returns int language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets; n int := 0;
begin
  for t in select * from public.support_tickets where status = 'solved' and solved_at < now() - interval '7 days' order by solved_at limit 500 for update skip locked loop
    perform app.add_support_message(t, 'event', '', '{"status":"closed","by":"system"}'); update public.support_tickets set status = 'closed' where id = t.id; n := n + 1;
  end loop;
  for t in select * from public.support_tickets where status = 'open' and reply_due_at < now() and overdue_told_at is null order by reply_due_at limit 200 for update skip locked loop
    update public.support_tickets set overdue_told_at = now() where id = t.id; perform app.email_support(t, 'support_late', 'support-late:' || t.id || ':' || extract(epoch from t.reply_due_at)::bigint); n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- help centre
create function public.get_help() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'section', section, 'title', title, 'summary', summary, 'body', body, 'updated_at', updated_at) order by sort_order, title), '[]') from public.help_articles where is_published
$$;
create function public.admin_save_article(p_article uuid, p_version int, p_slug text, p_section text, p_title text, p_summary text, p_body text, p_published boolean, p_sort int) returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.help_articles; v_title text := trim(coalesce(p_title, '')); v_body text := trim(replace(coalesce(p_body, ''), E'\r', ''));
begin
  perform app.require_platform('help.manage');
  if v_title = '' or (p_published and v_body = '') then raise exception 'ARTICLE_REQUIRED'; end if;
  if p_article is null then
    insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order, updated_by) values (p_slug, p_section, v_title, trim(coalesce(p_summary, '')), v_body, coalesce(p_published, false), coalesce(p_sort, 100), auth.uid()) returning * into a;
  else
    select * into a from public.help_articles where id = p_article for update; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if a.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
    update public.help_articles set slug = p_slug, section = p_section, title = v_title, summary = trim(coalesce(p_summary, '')), body = v_body, is_published = coalesce(p_published, false), sort_order = coalesce(p_sort, 100), version = version + 1, updated_by = auth.uid() where id = a.id;
  end if;
  perform app.audit(null, 'help.saved', 'help_article', a.id::text, jsonb_build_object('title', v_title, 'published', p_published), 'platform_staff');
  return a.id;
end $$;
create function public.admin_delete_article(p_article uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform app.require_platform('help.manage');
  delete from public.help_articles where id = p_article returning title into v; if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.audit(null, 'help.deleted', 'help_article', p_article::text, jsonb_build_object('title', v), 'platform_staff');
end $$;

-- ---------------------------------------------------------------- notices, access
alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check check (kind in ('lead','task','approval','post','billing','automation','support'));
alter table public.notification_settings drop constraint notification_settings_kind_check, add constraint notification_settings_kind_check check (kind in ('lead','task','approval','post','automation','support'));

do $$ declare t text; f record; begin
  foreach t in array array['support_tickets','support_messages','support_files','help_articles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('sees_ticket','is_support_staff','reply_target','email_support','add_support_message','check_message','open_my_ticket','open_support_ticket'))
       or (n.nspname = 'public' and p.proname in ('open_ticket','reply_to_ticket','solve_ticket','rate_ticket','add_support_file','admin_reply_ticket','admin_update_ticket','admin_support_summary','admin_support_team','run_support','get_help','admin_save_article','admin_delete_article')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'run_support' or f.proname = 'sees_ticket' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.get_help() to anon;
create policy support_tickets_read on public.support_tickets for select to authenticated using (app.sees_ticket(tenant_id, created_by) or (select app.platform_can('support.manage')));
create policy support_messages_read on public.support_messages for select to authenticated using (
  (select app.platform_can('support.manage')) or (kind <> 'note' and exists (select 1 from public.support_tickets t where t.id = ticket_id)));
create policy support_files_read on public.support_files for select to authenticated using (exists (select 1 from public.support_messages m where m.id = message_id));
create policy help_articles_read on public.help_articles for select to authenticated using ((select app.platform_can('help.manage')));

update public.features set release_status = 'beta', description = 'Your support tickets go to the front of the queue.' where key = 'priority_support';

-- A first set of articles. Staff edit them from then on.
insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('set-up-your-workspace', 'start', 'Set up your workspace', 'Tell Vorynto about your business and add your first brand.', 10, 'Your workspace is private to your company. Setting it up takes a few minutes.

## Do this first

1. Open the welcome page and answer the two essential questions: what your business does, and who you sell to. The rest is optional.
2. Open Brands and projects and add your brand.
3. In the brand, fill in the brand profile and upload your logo. New posters use both.
4. Open Team and invite the people who work with you.

## What you see in the menu

The Marketing section lists every module. A lock means the module isn’t in your plan yet. Tasks, Notifications and Team are in every workspace.', true),
('invite-your-team', 'account', 'Invite your team', 'Add people, choose what they can do, and limit them to certain brands.', 10, '## Invite someone

1. Open Team.
2. Enter their email and choose a role.
3. Choose whether they work on every brand or only some.
4. Choose Send invitation.

The invitation is sent by email, works only for that address, and expires after 7 days. A waiting invitation uses a seat in your plan. You can withdraw it at any time.

## Change or stop someone’s access

Open Team, then Edit access beside their name. Setting Access to Disabled stops them opening the workspace straight away. Their past work stays.

## Make your own role

If the ready-made roles don’t fit, choose Manage roles in Team and make one.', true),
('choose-your-notifications', 'account', 'Choose your notifications', 'Decide what you hear about, on the site and by email.', 20, '1. Open Notifications.
2. Under What you’re told about, tick what you want to see here and what you want by email.
3. Choose Save choices.

The choice is yours alone. It doesn’t change what your teammates receive. Messages about payment are always sent to the people who own the workspace.', true),
('get-help', 'account', 'Get help from our support team', 'Open a ticket, add a screenshot, and follow the conversation.', 30, 'Anyone in a workspace can ask for help, even while the workspace is read-only or suspended.

## Open a ticket

1. Open Help and support in your workspace.
2. Choose Ask for help.
3. Say what you were trying to do and what happened instead. A screenshot or PDF helps.

We reply on the ticket, and you get a notification. Reply there to continue the conversation.

## Who can see it

You see the tickets you opened. Owners and administrators see every ticket from the company.

## When it’s solved

Mark the ticket as solved, or we will after answering. Writing on a solved ticket opens it again. It closes for good a week after it was solved.

Never put a password or card number in a ticket. We will never ask for one.', true),
('make-a-poster', 'guides', 'Make a poster', 'Go from a short brief to an approved, downloadable design.', 10, 'You need the AI Poster Design module in your plan.

1. Open AI Poster Design and choose New poster.
2. Choose the brand and size, and describe the message. Type prices, dates and phone numbers exactly as they should appear: they are printed as you type them.
3. Choose Make three designs and pick the one you like.
4. Move, resize or rewrite anything in the editor, then save.
5. Choose Send for approval.

Once someone approves it, download it at full size or make a social post with it.

If you change an approved poster, the new version needs approval too. The approved one stays available.', true),
('plan-social-posts', 'guides', 'Plan and post on social media', 'Write captions for each channel, get them approved, and post on time.', 20, 'You need the Social Media Management module in your plan.

1. Open Social Media Management and choose New post.
2. Choose the channels. Ask AI for captions, or write your own.
3. Check every caption, add a picture, and choose a date if you have one.
4. Send it for approval.

When an approved post is due, you get a reminder. Copy each caption, post it from your own account, and choose Mark as posted.

Vorynto doesn’t post to your accounts for you yet.', true),
('collect-leads', 'guides', 'Collect leads with an enquiry form', 'Share a form, and let new enquiries arrive in your leads.', 30, 'You need the Lead Management CRM module in your plan.

1. Open Lead Management CRM, then Enquiry forms.
2. Fill in New form and choose Create form.
3. Copy the form’s link and share it on WhatsApp, in your social profile or on your website.

Each enquiry becomes a lead with its source. Set a next follow-up on every lead so nobody is forgotten: you are reminded when it’s due.

To bring in people you already know, use Import in the same module. Only add people who agreed to hear from you.', true),
('build-a-landing-page', 'guides', 'Build a landing page', 'Make one page for a campaign, with enquiries going into your leads.', 40, 'You need the Landing Page Builder module in your plan.

1. Open Landing Page Builder and choose New page.
2. Choose a layout to start from, and the brand.
3. Rewrite the words, change the pictures, and add or remove sections.
4. Check the preview, then publish.

Saving doesn’t change what visitors see. Only publishing does. Earlier published versions are kept, so you can bring one back.', true),
('automate-follow-ups', 'guides', 'Automate your follow-ups', 'Let Vorynto hand out leads, create tasks and remind people.', 50, 'You need the Marketing Automation module in your plan.

1. Open Marketing Automation and choose New automation.
2. Start from a ready-made one, or an empty one.
3. Choose when it starts, then add the steps in order.
4. Choose Save and try it to see what would happen. Trying it changes nothing.
5. Turn it on.

The page shows every run and what each step did. If you change a live automation, the change waits until you make it live. You can go back to an earlier version.', true),
('renew-or-change-plan', 'billing', 'Renew, change or cancel your plan', 'What happens to your price and access when you change something.', 10, 'Everything is under Subscription and billing. You need a role that can manage billing.

## Renew

We don’t charge you automatically. Before your period ends, choose Renew now and pay. You can renew from 30 days before the end.

## Move to a higher plan

The new plan starts at once. You pay only the difference for the time left.

## Move to a lower plan

It starts at your next renewal. You keep what you paid for until then.

## Cancel

Choose Cancel subscription. You can keep working until the end of the period. After that the workspace becomes read-only and your data is kept.

Invoices are on the same page.', true),
('workspace-is-read-only', 'billing', 'Why is my workspace read-only?', 'Your data is safe. Here is how to start working again.', 20, 'A workspace becomes read-only when a trial ends, or when a subscription isn’t renewed in time. You can still open and read everything. Nothing is deleted.

To start again, open Subscription and billing and choose a plan or renew. It opens up as soon as the payment is confirmed.

If you have paid and it’s still read-only, open a ticket from Help and support. Include the date and amount of the payment, but never your card number.', true);
