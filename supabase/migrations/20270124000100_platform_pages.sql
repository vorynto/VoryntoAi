-- Super Admin: AI agents that can be switched off, guidance for whole industries, and one view of whether everything is running.
insert into public.platform_role_permissions (role, permission) values
  ('platform_admin','knowledge.manage'), ('content_admin','knowledge.manage'), ('platform_admin','system.view'), ('ai_infra_admin','system.view') on conflict do nothing;

-- ---------------------------------------------------------------- agents
create table public.ai_agents (
  key text primary key, -- as the worker writes it in ai_runs.agent
  name text not null,
  description text not null,
  kinds text[] not null, -- the work it does, as in ai_jobs.kind
  without_it text not null, -- what customers get while it is off
  is_enabled boolean not null default true,
  sort_order int not null default 100,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index ai_agents_updated_by_idx on public.ai_agents (updated_by) where updated_by is not null;
insert into public.ai_agents (key, name, description, kinds, without_it, sort_order) values
('orchestrator','Master agent','Turns a request in the AI Command Center into a plan to approve.','{command.plan}','Requests are planned by fixed rules.',10),
('graphic_designer','Graphic Designer','Writes the words on posters. Layouts are fixed designs.','{poster.generate}','Posters are made from the customer’s own words.',20),
('content_writer','Content Writer','Writes captions and plans a month of posts.','{post.write,post.plan}','Captions and months are made from the customer’s own words.',30),
('video_producer','Video Producer','Writes the script of a video.','{video.write}','Scripts are made from the customer’s own words.',40),
('ads_specialist','Ads Specialist','Writes Meta and Google ads to approve.','{ads.write}','Ads are made from the customer’s own words.',50),
('email_marketer','Email Marketer','Drafts marketing emails.','{email.write}','Emails are made from the customer’s own words.',60),
('whatsapp_assistant','WhatsApp Assistant','Answers chats from a company’s saved facts.','{whatsapp.reply}','Every chat goes to a person.',70),
('voice_assistant','Voice Assistant','Follows the call script and answers from saved facts.','{call.turn}','Calls follow the script only.',80),
('support_assistant','Support Assistant','Answers questions about Vorynto AI from help articles.','{help.answer}','People see matching help articles.',90);

create function public.admin_set_agent(p_key text, p_enabled boolean) returns void language plpgsql security definer set search_path = '' as $$
declare a public.ai_agents;
begin
  perform app.require_platform('ai.manage');
  select * into a from public.ai_agents where key = p_key for update; if not found or p_enabled is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if a.is_enabled = p_enabled then return; end if;
  update public.ai_agents set is_enabled = p_enabled, updated_by = auth.uid(), updated_at = now() where key = p_key;
  perform app.audit(null, case when p_enabled then 'agent.on' else 'agent.off' end, 'ai_agent', p_key, jsonb_build_object('name', a.name), 'platform_staff');
end $$;
create function public.admin_agents() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('ai.manage');
  return (select jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name, 'description', a.description, 'without_it', a.without_it, 'is_enabled', a.is_enabled,
      'jobs', coalesce(j.n, 0), 'jobs_failed', coalesce(j.bad, 0), 'calls', coalesce(r.n, 0), 'problems', coalesce(r.bad, 0), 'cost_micros', coalesce(r.cost, 0), 'last_used_at', j.last) order by a.sort_order)
    from public.ai_agents a
    left join lateral (select count(*) n, count(*) filter (where x.status = 'failed') bad, max(x.created_at) last from public.ai_jobs x where x.kind = any (a.kinds) and x.created_at > now() - interval '30 days') j on true
    left join lateral (select count(*) n, count(*) filter (where x.status <> 'succeeded') bad, sum(x.cost_micros) cost from public.ai_runs x where x.agent = a.key and x.created_at > now() - interval '30 days') r on true);
end $$;

-- ---------------------------------------------------------------- guidance for everyone, or for one kind of business
create table public.platform_guidance (
  id uuid primary key default gen_random_uuid(),
  category text not null default '' check (length(category) <= 80), -- empty means every business. Otherwise as in tenants.business_category
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  is_published boolean not null default false,
  sort_order int not null default 100 check (sort_order between 1 and 999),
  version int not null default 1,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index platform_guidance_updated_by_idx on public.platform_guidance (updated_by) where updated_by is not null;
create trigger platform_guidance_touch before update on public.platform_guidance for each row execute function app.touch_updated_at();
create function public.admin_save_guidance(p_id uuid, p_version int, p_category text, p_title text, p_body text, p_published boolean, p_sort int) returns uuid language plpgsql security definer set search_path = '' as $$
declare g public.platform_guidance; v_title text := trim(coalesce(p_title, '')); v_body text := trim(replace(coalesce(p_body, ''), E'\r', ''));
begin
  perform app.require_platform('knowledge.manage');
  if length(v_title) not between 1 and 120 or length(v_body) > 2000 or (coalesce(p_published, false) and v_body = '') or coalesce(p_sort, 100) not between 1 and 999 then raise exception 'GUIDANCE_REQUIRED'; end if;
  if p_id is null then
    insert into public.platform_guidance (category, title, body, is_published, sort_order, updated_by) values (trim(coalesce(p_category, '')), v_title, v_body, coalesce(p_published, false), coalesce(p_sort, 100), auth.uid()) returning * into g;
  else
    select * into g from public.platform_guidance where id = p_id for update; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if g.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
    update public.platform_guidance set category = trim(coalesce(p_category, '')), title = v_title, body = v_body, is_published = coalesce(p_published, false), sort_order = coalesce(p_sort, 100), version = version + 1, updated_by = auth.uid() where id = g.id;
  end if;
  perform app.audit(null, 'guidance.saved', 'platform_guidance', g.id::text, jsonb_build_object('title', v_title, 'published', coalesce(p_published, false)), 'platform_staff');
  return g.id;
end $$;
create function public.admin_delete_guidance(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform app.require_platform('knowledge.manage');
  delete from public.platform_guidance where id = p_id returning title into v; if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.audit(null, 'guidance.deleted', 'platform_guidance', p_id::text, jsonb_build_object('title', v), 'platform_staff');
end $$;
/* At most six notes: the ones for this kind of business first. */
create function app.guidance_for(p_category text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', g.title, 'text', g.body) order by g.category = '', g.sort_order, g.title), '[]')
  from (select * from public.platform_guidance where is_published and category in ('', coalesce(p_category, '')) order by category = '', sort_order, title limit 6) g
$$;
-- Drafts. Nothing is used until someone has read and published it.
insert into public.platform_guidance (category, title, body) values
('', 'Honest claims', 'Don’t promise results, rankings or savings. Don’t say “best”, “number one” or “guaranteed” unless the business gave proof. Don’t invent reviews, awards or customer numbers.'),
('Real estate', 'Property advertising', 'Remind the business to print the project’s RERA registration number. Don’t promise returns, possession dates or approvals the business didn’t state.'),
('Healthcare', 'Health claims', 'Don’t promise a cure or compare treatments. Don’t use fear. Suggest a consultation, not a diagnosis.'),
('Dental clinic', 'Dental claims', 'Don’t promise painless or permanent results. Suggest a check-up, not a diagnosis.'),
('Financial services', 'Financial claims', 'Don’t promise returns or approval. Remind the business to print the risk statement and registration its regulator asks for.'),
('Education', 'Course claims', 'Don’t promise marks, ranks, jobs or salaries.');

-- ---------------------------------------------------------------- the worker is told both
do $do$
declare f text := 'public.claim_ai_job(text, integer)'; v text := replace(pg_get_functiondef('public.claim_ai_job(text, integer)'::regprocedure), chr(13), '');
  a text := '''profile'', t.business_profile) from public.tenants t'; b text := 'from app.usable_providers(j.tenant_id) p where ';
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 or (length(v) - length(replace(v, b, ''))) / length(b) <> 1 then raise exception 'claim_ai_job is not as expected'; end if;
  -- Replies to customers use the company's own facts and nothing else, so they are not given this.
  v := replace(v, a, '''profile'', t.business_profile, ''guidance'', case when j.kind in (''whatsapp.reply'',''call.turn'',''help.answer'') then ''[]''::jsonb else app.guidance_for(t.business_category) end) from public.tenants t');
  v := replace(v, b, b || 'not exists (select 1 from public.ai_agents g where j.kind = any (g.kinds) and not g.is_enabled) and ');
  execute v;
end $do$;

-- ---------------------------------------------------------------- is everything running
create function public.admin_system() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('system.view');
  return jsonb_build_object(
    'now', now(), 'database_bytes', pg_database_size(current_database()),
    'workers', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'last_seen_at', last_seen_at, 'alive', last_seen_at > now() - interval '2 minutes') order by last_seen_at desc), '[]') from (select * from public.ai_workers order by last_seen_at desc limit 10) w),
    'jobs', (select jsonb_build_object('waiting', count(*) filter (where status = 'queued' and run_after <= now()), 'running', count(*) filter (where status = 'running'), 'failed', count(*) filter (where status = 'failed' and finished_at > now() - interval '1 day'),
      'done', count(*) filter (where status = 'succeeded' and finished_at > now() - interval '1 day'), 'oldest', min(run_after) filter (where status = 'queued' and run_after <= now())) from public.ai_jobs where status in ('queued','running') or finished_at > now() - interval '1 day'),
    'email', (select jsonb_build_object('waiting', count(*) filter (where status = 'pending'), 'failed', count(*) filter (where status not in ('pending','sent')), 'oldest', min(created_at) filter (where status = 'pending')) from public.email_outbox where status <> 'sent'),
    'setup', (select jsonb_build_object('open', count(*), 'oldest', min(created_at)) from public.tenant_provisioning_jobs where status <> 'succeeded'),
    'payments', (select jsonb_build_object('failed', count(*) filter (where status = 'failed'), 'last', max(received_at)) from public.billing_webhook_events),
    'webhooks', (select jsonb_build_object('waiting', count(*) filter (where status = 'queued'), 'failed', count(*) filter (where status = 'failed' and created_at > now() - interval '1 day')) from public.webhook_deliveries),
    'failures', (select coalesce(jsonb_agg(x), '[]') from (select kind, coalesce(error, '') error, count(*) n, max(finished_at) last from public.ai_jobs where status = 'failed' and finished_at > now() - interval '7 days' group by 1, 2 order by 3 desc limit 10) x));
end $$;
create function public.admin_template_use() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('knowledge.manage');
  return (select coalesce(jsonb_object_agg(t, n), '{}') from (select document ->> 'template' t, count(distinct design_id) n from public.design_versions where created_at > now() - interval '30 days' and document ->> 'template' is not null group by 1) x);
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['ai_agents','platform_guidance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'app' and p.proname = 'guidance_for')
    or (n.nspname = 'public' and p.proname in ('admin_set_agent','admin_agents','admin_save_guidance','admin_delete_guidance','admin_system','admin_template_use')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant select on public.platform_guidance to authenticated;
create policy platform_guidance_read on public.platform_guidance for select to authenticated using ((select app.platform_can('knowledge.manage')));
