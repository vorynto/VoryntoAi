-- Rules that decide who gets a new lead, files on tasks, and @mentions in task comments.

-- ---------------------------------------------------------------- lead rules
create table public.lead_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  position int not null,
  name text not null check (length(name) between 1 and 80),
  brand_id uuid,
  sources text[] not null default '{}' check (sources <@ array['form','phone','whatsapp','walk_in','referral','website','social','meta_ads','google_ads','event','other']),
  cities text[] not null default '{}' check (cardinality(cities) <= 100),
  interests text[] not null default '{}' check (cardinality(interests) <= 100),
  campaigns text[] not null default '{}' check (cardinality(campaigns) <= 100),
  -- The same words, ready to compare. Written by save_lead_rule.
  city_keys text[] not null default '{}',
  interest_keys text[] not null default '{}',
  campaign_keys text[] not null default '{}',
  is_on boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index lead_rules_order_idx on public.lead_rules (tenant_id, position);
create index lead_rules_brand_idx on public.lead_rules (tenant_id, brand_id);
create table public.lead_rule_people (
  tenant_id uuid not null,
  rule_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_assigned_at timestamptz,
  primary key (rule_id, user_id),
  foreign key (tenant_id, rule_id) references public.lead_rules (tenant_id, id) on delete cascade
);
create index lead_rule_people_user_idx on public.lead_rule_people (user_id);
create index lead_rule_people_tenant_idx on public.lead_rule_people (tenant_id, rule_id);
create trigger lead_rules_lock_tenant before update on public.lead_rules for each row execute function app.lock_tenant_id();
create trigger lead_rule_people_lock_tenant before update on public.lead_rule_people for each row execute function app.lock_tenant_id();

-- Whole words only, so "Salem" is not found inside another name. Punctuation, capitals and extra spaces don't matter.
create function app.plain_words(p text) returns text language sql immutable set search_path = '' as $$
  select ' ' || trim(regexp_replace(lower(p), '[[:space:][:punct:]]+', ' ', 'g')) || ' '
$$;
-- The first rule that fits and has somebody who can take the lead.
create function app.rule_for(p_tenant uuid, p_brand uuid, p_source text, v jsonb) returns public.lead_rules language plpgsql stable security definer set search_path = '' as $$
declare r public.lead_rules; c text := app.plain_words(v ->> 'city'); i text := app.plain_words(v ->> 'interest'); m text := app.plain_words(v ->> 'campaign');
begin
  for r in select * from public.lead_rules where tenant_id = p_tenant and is_on and (brand_id is null or brand_id = p_brand) and (sources = '{}' or p_source = any (sources))
      and (city_keys = '{}' or exists (select 1 from unnest(city_keys) w where position(w in c) > 0)) and (interest_keys = '{}' or exists (select 1 from unnest(interest_keys) w where position(w in i) > 0))
      and (campaign_keys = '{}' or exists (select 1 from unnest(campaign_keys) w where position(w in m) > 0)) order by position, created_at loop
    if exists (select 1 from public.lead_rule_people p where p.rule_id = r.id and app.can_hold_lead(p_tenant, p.user_id, p_brand)) then return r; end if;
  end loop;
  return null;
end $$;
create function app.next_for_rule(p_rule uuid, p_tenant uuid, p_brand uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select user_id from public.lead_rule_people where rule_id = p_rule and app.can_hold_lead(p_tenant, user_id, p_brand) order by last_assigned_at nulls first, user_id limit 1
$$;
-- Who gets a new lead: the person chosen for where it came from, then the first rule that fits, then whoever's turn it is. Callers hold app.lock_leads.
create function app.share_lead(p_tenant uuid, p_brand uuid, p_source text, v jsonb, p_fixed uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.lead_rules; u uuid;
begin
  if p_fixed is not null and app.can_hold_lead(p_tenant, p_fixed, p_brand) then return jsonb_build_object('owner', p_fixed); end if;
  r := app.rule_for(p_tenant, p_brand, p_source, v);
  if r.id is null then return jsonb_build_object('owner', app.next_in_rotation(p_tenant, p_brand)); end if;
  u := app.next_for_rule(r.id, p_tenant, p_brand);
  update public.lead_rule_people set last_assigned_at = clock_timestamp() where rule_id = r.id and user_id = u;
  update public.lead_rules set last_used_at = now() where id = r.id;
  return jsonb_build_object('owner', u, 'rule', r.name);
end $$;

create function app.clean_words(p text[]) returns text[] language plpgsql immutable set search_path = '' as $$
declare v text[];
begin
  select coalesce(array_agg(t order by n), '{}') into v from (select (array_agg(trim(x) order by n))[1] t, min(n) n from unnest(p) with ordinality y(x, n) where trim(regexp_replace(x, '[[:space:][:punct:]]+', ' ', 'g')) <> '' group by lower(trim(x))) z;
  if exists (select 1 from unnest(v) x where length(x) > 120) or cardinality(v) > 100 then raise exception 'LEAD_RULE_WORDS'; end if;
  return v;
end $$;
create function public.save_lead_rule(p_tenant uuid, p_rule uuid, p_data jsonb, p_people uuid[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.lead_rules; v public.lead_rules;
begin
  perform app.require_crm(p_tenant, null, 'leads.manage');
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'INVALID_LEAD_RULE'; end if;
  perform app.lock_leads(p_tenant);
  if p_rule is not null then select * into r from public.lead_rules where id = p_rule and tenant_id = p_tenant; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if; end if;
  v.name := left(trim(coalesce(p_data ->> 'name', '')), 80); if v.name = '' then raise exception 'LEAD_RULE_NAME'; end if;
  v.brand_id := nullif(p_data ->> 'brand', '')::uuid;
  if v.brand_id is not null and not exists (select 1 from public.brands where id = v.brand_id and tenant_id = p_tenant) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select coalesce(array_agg(distinct x), '{}') into v.sources from jsonb_array_elements_text(coalesce(p_data -> 'sources', '[]')) x;
  v.cities := app.clean_words(array(select jsonb_array_elements_text(coalesce(p_data -> 'cities', '[]'))));
  v.interests := app.clean_words(array(select jsonb_array_elements_text(coalesce(p_data -> 'interests', '[]'))));
  v.campaigns := app.clean_words(array(select jsonb_array_elements_text(coalesce(p_data -> 'campaigns', '[]'))));
  v.is_on := coalesce((p_data ->> 'on')::boolean, true);
  if v.brand_id is null and v.sources || v.cities || v.interests || v.campaigns = '{}' then raise exception 'LEAD_RULE_EMPTY'; end if;
  if coalesce(cardinality(p_people), 0) = 0 then raise exception 'LEAD_RULE_PEOPLE'; end if;
  if exists (select 1 from unnest(p_people) u where u is null or not app.user_has_permission(u, p_tenant, 'leads.edit') or (v.brand_id is not null and not app.can_hold_lead(p_tenant, u, v.brand_id))) then raise exception 'INVALID_ASSIGNEE'; end if;
  if p_rule is null then
    if (select count(*) from public.lead_rules where tenant_id = p_tenant) >= 50 then raise exception 'TOO_MANY_LEAD_RULES'; end if;
    insert into public.lead_rules (tenant_id, position, name, brand_id, sources, cities, interests, campaigns, is_on)
      values (p_tenant, (select coalesce(max(position), 0) + 1 from public.lead_rules where tenant_id = p_tenant), v.name, v.brand_id, v.sources, v.cities, v.interests, v.campaigns, v.is_on) returning * into r;
  else
    update public.lead_rules set name = v.name, brand_id = v.brand_id, sources = v.sources, cities = v.cities, interests = v.interests, campaigns = v.campaigns, is_on = v.is_on where id = r.id;
  end if;
  update public.lead_rules set city_keys = array(select app.plain_words(x) from unnest(v.cities) x), interest_keys = array(select app.plain_words(x) from unnest(v.interests) x), campaign_keys = array(select app.plain_words(x) from unnest(v.campaigns) x) where id = r.id;
  delete from public.lead_rule_people where rule_id = r.id and user_id <> all (p_people);
  insert into public.lead_rule_people (tenant_id, rule_id, user_id) select distinct p_tenant, r.id, u from unnest(p_people) u on conflict do nothing;
  perform app.audit(p_tenant, case when p_rule is null then 'lead_rule.created' else 'lead_rule.updated' end, 'lead_rule', r.id::text, jsonb_build_object('name', v.name, 'on', v.is_on, 'people', cardinality(p_people)));
  return r.id;
end $$;
create function app.open_lead_rule(p_rule uuid) returns public.lead_rules language plpgsql security definer set search_path = '' as $$
declare r public.lead_rules;
begin
  select * into r from public.lead_rules where id = p_rule; if not found or not app.is_member(r.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_crm(r.tenant_id, null, 'leads.manage'); perform app.lock_leads(r.tenant_id); return r;
end $$;
create function public.move_lead_rule(p_rule uuid, p_up boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.lead_rules := app.open_lead_rule(p_rule);
begin
  -- Half a place past its neighbour, then everything is numbered again.
  update public.lead_rules x set position = y.n from (
    select z.id, row_number() over (order by z.n + case when z.id = r.id then case when p_up then -1.5 else 1.5 end else 0 end) n
      from (select id, row_number() over (order by position, created_at) n from public.lead_rules where tenant_id = r.tenant_id) z) y where x.id = y.id;
end $$;
create function public.delete_lead_rule(p_rule uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.lead_rules := app.open_lead_rule(p_rule);
begin
  delete from public.lead_rules where id = r.id;
  perform app.audit(r.tenant_id, 'lead_rule.deleted', 'lead_rule', r.id::text, jsonb_build_object('name', r.name));
end $$;
-- Who would get a lead like this one. Nothing is saved and nobody loses a turn.
create function public.test_lead_rules(p_tenant uuid, p_brand uuid, p_source text, p_lead jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.lead_rules; u uuid;
begin
  perform app.require_crm(p_tenant, p_brand, 'leads.manage'); if p_brand is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  r := app.rule_for(p_tenant, p_brand, p_source, app.clean_lead(p_lead || '{"name":"x","phone":"","email":"x@example.com","value_minor":null}'));
  if r.id is not null then return jsonb_build_object('rule', r.name, 'to', app.next_for_rule(r.id, p_tenant, p_brand)); end if;
  select user_id into u from public.lead_rotation where tenant_id = p_tenant and app.can_hold_lead(p_tenant, user_id, p_brand) order by last_assigned_at nulls first, user_id limit 1;
  return jsonb_build_object('rule', null, 'to', u);
end $$;

-- Every door a lead comes through by itself asks the rules first.
do $$
declare e record; v text;
begin
  for e in select * from (values
    ('public.submit_lead_form(text,jsonb,text,text,jsonb)', 'v_to := case when f.assigned_to is not null and app.can_hold_lead(f.tenant_id, f.assigned_to, f.brand_id) then f.assigned_to else app.next_in_rotation(f.tenant_id, f.brand_id) end;',
      'v := v || app.share_lead(f.tenant_id, f.brand_id, ''form'', v, f.assigned_to); v_to := (v ->> ''owner'')::uuid;'),
    ('public.submit_lead_form(text,jsonb,text,text,jsonb)', 'jsonb_build_object(''source'', ''form'', ''form'', f.title, ''consent'', left(p_consent, 500))', 'jsonb_build_object(''source'', ''form'', ''form'', f.title, ''consent'', left(p_consent, 500)) || case when v ? ''rule'' then jsonb_build_object(''rule'', v -> ''rule'') else ''{}'' end'),
    ('public.receive_lead(uuid,text,text,text,jsonb,text,text,text,boolean)', 'l := app.insert_lead(s.tenant_id, s.brand_id, v, v_from,', 'v := v || app.share_lead(s.tenant_id, s.brand_id, v_from, v, s.assigned_to); l := app.insert_lead(s.tenant_id, s.brand_id, v, v_from,'),
    ('public.receive_lead(uuid,text,text,text,jsonb,text,text,text,boolean)', 'case when s.assigned_to is not null and app.can_hold_lead(s.tenant_id, s.assigned_to, s.brand_id) then s.assigned_to else app.next_in_rotation(s.tenant_id, s.brand_id) end, null', '(v ->> ''owner'')::uuid, null'),
    ('public.receive_lead(uuid,text,text,text,jsonb,text,text,text,boolean)', 'jsonb_build_object(''source'', v_from, ''through'', s.name, ''consent'', left(p_consent, 500))', 'jsonb_build_object(''source'', v_from, ''through'', s.name, ''consent'', left(p_consent, 500)) || case when v ? ''rule'' then jsonb_build_object(''rule'', v -> ''rule'') else ''{}'' end'),
    ('app.chat_lead(uuid)', 'l := app.insert_lead(c.tenant_id, c.brand_id, v, ''whatsapp'', ''unknown'', case when c.assigned_to is not null and app.can_hold_lead(c.tenant_id, c.assigned_to, c.brand_id) then c.assigned_to else app.next_in_rotation(c.tenant_id, c.brand_id) end, null', 'v := v || app.share_lead(c.tenant_id, c.brand_id, ''whatsapp'', v, c.assigned_to); l := app.insert_lead(c.tenant_id, c.brand_id, v, ''whatsapp'', ''unknown'', (v ->> ''owner'')::uuid, null'),
    ('app.chat_lead(uuid)', 'app.log_lead(l, ''created'', '''', ''{"source":"whatsapp"}'')', 'app.log_lead(l, ''created'', '''', ''{"source":"whatsapp"}''::jsonb || case when v ? ''rule'' then jsonb_build_object(''rule'', v -> ''rule'') else ''{}'' end)'),
    ('public.import_leads(uuid,uuid,jsonb,text,text,boolean)', 'l := app.insert_lead(p_tenant, p_brand, v, p_source, p_consent, case when p_share_out then app.next_in_rotation(p_tenant, p_brand) end, null', 'if p_share_out then v := v || app.share_lead(p_tenant, p_brand, p_source, v, null); end if; l := app.insert_lead(p_tenant, p_brand, v, p_source, p_consent, (v ->> ''owner'')::uuid, null'),
    ('public.import_leads(uuid,uuid,jsonb,text,text,boolean)', 'jsonb_build_object(''source'', p_source, ''imported'', true)', 'jsonb_build_object(''source'', p_source, ''imported'', true) || case when v ? ''rule'' then jsonb_build_object(''rule'', v -> ''rule'') else ''{}'' end')
  ) x(f, a, b) loop
    v := replace(pg_get_functiondef(e.f::regprocedure), chr(13), '');
    if (length(v) - length(replace(v, e.a, ''))) / length(e.a) <> 1 then raise exception '% is not as expected: %', e.f, e.a; end if;
    execute replace(v, e.a, e.b);
  end loop;
end $$;

-- ---------------------------------------------------------------- files on tasks
create table public.task_files (
  id uuid primary key,
  tenant_id uuid not null,
  task_id uuid not null,
  name text not null check (length(name) between 1 and 160),
  mime text not null check (mime in ('image/jpeg','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain')),
  bytes int not null check (bytes between 1 and 10485760),
  storage_path text generated always as (tenant_id::text || '/' || id::text) stored,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, task_id) references public.tasks (tenant_id, id) on delete cascade
);
create index task_files_task_idx on public.task_files (task_id, created_at);
create index task_files_tenant_idx on public.task_files (tenant_id, task_id);
create index task_files_added_by_idx on public.task_files (added_by);
-- Private bucket with no policies: only the server reads and writes it, after checking the task_files row.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-files', 'task-files', false, 10485760, array['image/jpeg','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create trigger task_files_lock_tenant before update on public.task_files for each row execute function app.lock_tenant_id();
create trigger task_files_storage after insert or delete on public.task_files for each row execute function app.sync_storage_usage();
create or replace function app.storage_mb(p_tenant uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select ceil(((select coalesce(sum(bytes), 0) from public.brand_assets where tenant_id = p_tenant) + (select coalesce(sum(bytes), 0) from public.video_renders where tenant_id = p_tenant and status = 'ready')
    + (select coalesce(sum(bytes), 0) from public.task_files where tenant_id = p_tenant)) / 1048576.0)::bigint
$$;
alter table public.task_activities drop constraint task_activities_kind_check, add constraint task_activities_kind_check check (kind in ('created','comment','status','assigned','edited','file','file_removed'));

create function public.add_task_file(p_id uuid, p_task uuid, p_name text, p_mime text, p_bytes int) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, true); v text := coalesce(nullif(left(trim(p_name), 160), ''), 'file');
begin
  if (select count(*) from public.task_files where task_id = t.id) >= 20 then raise exception 'TOO_MANY_TASK_FILES'; end if;
  insert into public.task_files (id, tenant_id, task_id, name, mime, bytes, added_by) values (p_id, t.tenant_id, t.id, v, p_mime, p_bytes, auth.uid());
  perform app.log_task(t, 'file', '', jsonb_build_object('name', v, 'file', p_id));
end $$;
-- Whoever added a file may take it away again, and so may anyone who can change the task. Returns where the file is kept, so the server can remove it.
create function public.delete_task_file(p_file uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f public.task_files; t public.tasks;
begin
  select * into f from public.task_files where id = p_file; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  t := app.open_task(f.task_id, true);
  if f.added_by is distinct from auth.uid() then perform app.require_tasks(t.tenant_id, t.brand_id); end if;
  delete from public.task_files where id = f.id;
  perform app.log_task(t, 'file_removed', '', jsonb_build_object('name', f.name));
  return f.storage_path;
end $$;
-- The upload failed after the row was made. Server only.
create function public.forget_task_file(p_file uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.task_activities a using public.task_files f where f.id = p_file and a.task_id = f.task_id and a.kind = 'file' and a.meta ->> 'file' = p_file::text;
  delete from public.task_files where id = p_file;
$$;

-- ---------------------------------------------------------------- mentions
create function app.can_read_task(t public.tasks, p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenant_memberships where tenant_id = t.tenant_id and user_id = p_user and status = 'active')
    and (t.assigned_to is not distinct from p_user or (app.user_has_permission(p_user, t.tenant_id, 'tasks.view') and app.user_in_brand(t.tenant_id, p_user, t.brand_id)))
$$;
-- People who can be mentioned on a task: those who can open it.
create function public.task_people(p_task uuid) returns table (user_id uuid, name text) language plpgsql stable security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task; if not found or not app.can_read_task(t, auth.uid()) then return; end if;
  return query select m.user_id, coalesce(nullif(p.full_name, ''), p.email) from public.tenant_memberships m join public.profiles p on p.id = m.user_id where m.tenant_id = t.tenant_id and app.can_read_task(t, m.user_id) order by 2;
end $$;
drop function public.comment_on_task(uuid, text);
create function public.comment_on_task(p_task uuid, p_body text, p_mentions uuid[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare t public.tasks := app.open_task(p_task, true); v text := left(trim(coalesce(p_body, '')), 2000); a bigint; v_who uuid[]; v_by text;
begin
  if v = '' then raise exception 'COMMENT_REQUIRED'; end if;
  if (select count(*) from public.task_activities where task_id = t.id) >= 1000 then raise exception 'INVALID_TASK'; end if;
  select coalesce(array_agg(distinct u), '{}') into v_who from unnest(p_mentions) u where u is not null;
  if cardinality(v_who) > 20 then raise exception 'TOO_MANY_MENTIONS'; end if;
  if exists (select 1 from unnest(v_who) u where not app.can_read_task(t, u)) then raise exception 'MENTION_CANNOT_SEE'; end if;
  a := app.log_task(t, 'comment', v, case when v_who = '{}' then '{}' else jsonb_build_object('mentions', to_jsonb(v_who)) end);
  select coalesce(nullif(full_name, ''), email) into v_by from public.profiles where id = auth.uid();
  perform app.notify(t.tenant_id, u, 'task', 'task_mention', 'task-mention:' || a || ':' || u, jsonb_build_object('title', t.title, 'task', t.id, 'by', v_by, 'said', left(v, 300)), 'task_mention', null) from unnest(v_who) u where u <> auth.uid();
  -- Someone who was mentioned hears about it once, not twice.
  perform app.notify_task(t, u, 'task_comment', 'task-comment:' || a, null) from (select distinct x from unnest(array[t.assigned_to, t.created_by]) x) y(u) where u is not null and u <> auth.uid() and u <> all (v_who)
    and (u = t.assigned_to or app.user_in_brand(t.tenant_id, u, t.brand_id));
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['lead_rules','lead_rule_people','task_files'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('plain_words','rule_for','next_for_rule','share_lead','clean_words','open_lead_rule','can_read_task'))
       or (n.nspname = 'public' and p.proname in ('save_lead_rule','move_lead_rule','delete_lead_rule','test_lead_rules','add_task_file','delete_task_file','forget_task_file','task_people','comment_on_task')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'forget_task_file' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy lead_rules_read on public.lead_rules for select to authenticated using (app.can(tenant_id, 'leads.manage', null) or app.has_support_access(tenant_id));
create policy lead_rule_people_read on public.lead_rule_people for select to authenticated using (exists (select 1 from public.lead_rules r where r.id = rule_id));
create policy task_files_read on public.task_files for select to authenticated using (exists (select 1 from public.tasks t where t.id = task_id));
