-- Documents whose words become facts once a person has checked them, and a score that says which lead to call first.

-- ---------------------------------------------------------------- documents
alter table public.brand_assets drop constraint brand_assets_file_check, add constraint brand_assets_file_check check (case
    when kind in ('logo','photo') then mime in ('image/png','image/jpeg','image/webp') and bytes between 1 and 10485760 and width is not null and height is not null
    when kind = 'video' then mime in ('video/mp4','video/webm','video/quicktime') and bytes between 1 and 52428800
    when kind = 'audio' then mime in ('audio/mpeg','audio/mp4','audio/wav') and bytes between 1 and 52428800
    when kind = 'document' then mime in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain') and bytes between 1 and 52428800
    else false end);
update storage.buckets set allowed_mime_types = array['video/mp4','video/webm','video/quicktime','audio/mpeg','audio/mp4','audio/wav','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain'] where id = 'brand-media';

create table public.knowledge_documents (
  asset_id uuid primary key references public.brand_assets (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  status text not null default 'reading' check (status in ('reading','ready','failed')),
  failure text not null default '' check (length(failure) <= 200),
  notes text[] not null default '{}' check (notes <@ array['long','hidden','pages']), -- what was left out
  tries int not null default 1,
  asked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index knowledge_documents_tenant_idx on public.knowledge_documents (tenant_id, created_at desc);
create trigger knowledge_documents_touch before update on public.knowledge_documents for each row execute function app.touch_updated_at();
create trigger knowledge_documents_lock_tenant before update on public.knowledge_documents for each row execute function app.lock_tenant_id();
/* What was found. Nothing here is used for an answer until someone keeps it as a fact. */
create table public.document_parts (
  asset_id uuid not null references public.knowledge_documents (asset_id) on delete cascade,
  n int not null check (n between 1 and 200),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  kind text not null check (kind in ('product','service','price','question','policy','other')),
  title text not null check (length(title) between 1 and 160),
  body text not null check (length(body) between 1 and 2000),
  kept boolean not null default false,
  primary key (asset_id, n)
);
alter table public.knowledge_facts add column document_id uuid references public.knowledge_documents (asset_id) on delete set null;
create index knowledge_facts_document_idx on public.knowledge_facts (document_id) where document_id is not null;
alter table public.ai_jobs drop constraint ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply','ads.write','video.write','video.render','call.turn','help.answer','document.read'));

create function app.open_document(p_asset uuid) returns public.knowledge_documents language plpgsql security definer set search_path = '' as $$
declare d public.knowledge_documents;
begin
  select * into d from public.knowledge_documents where asset_id = p_asset for update;
  if not found or not app.can_access_brand(d.tenant_id, d.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_facts(d.tenant_id, d.brand_id);
  return d;
end $$;
/* Costs no credits: no model is used. */
create function public.read_document(p_asset uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.brand_assets; d public.knowledge_documents;
begin
  select * into a from public.brand_assets where id = p_asset and status = 'ready' and kind = 'document' for update;
  if not found or not app.can_access_brand(a.tenant_id, a.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_facts(a.tenant_id, a.brand_id);
  if a.bytes > 20971520 then raise exception 'DOCUMENT_TOO_LARGE'; end if;
  if exists (select 1 from public.knowledge_documents where asset_id = a.id and status <> 'failed') then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('documents:' || a.tenant_id, 0));
  if (select count(*) from public.ai_jobs where tenant_id = a.tenant_id and kind = 'document.read' and created_at > now() - interval '1 day') >= 50 then raise exception 'TOO_MANY_DOCUMENTS'; end if;
  insert into public.knowledge_documents (asset_id, tenant_id, brand_id, asked_by) values (a.id, a.tenant_id, a.brand_id, auth.uid())
    on conflict (asset_id) do update set status = 'reading', failure = '', notes = '{}', tries = public.knowledge_documents.tries + 1, asked_by = auth.uid() returning * into d;
  insert into public.ai_jobs (tenant_id, kind, entity_id, input, idempotency_key, created_by) values (a.tenant_id, 'document.read', a.id, '{}', 'document:' || a.id || ':' || d.tries, auth.uid());
end $$;
create function public.complete_document(p_job uuid, p_token uuid, p_parts jsonb, p_notes text[]) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; d public.knowledge_documents;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'document.read' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select * into d from public.knowledge_documents where asset_id = j.entity_id and status = 'reading' for update;
  if not found then perform app.finish_job(j.id, 'cancelled', null); return false; end if;
  if coalesce(jsonb_array_length(p_parts), 0) = 0 then perform app.finish_job(j.id, 'failed', 'no_text'); return true; end if;
  delete from public.document_parts where asset_id = d.asset_id;
  insert into public.document_parts (asset_id, n, tenant_id, kind, title, body) select d.asset_id, x.n, d.tenant_id, x.p ->> 'kind', x.p ->> 'title', x.p ->> 'body' from jsonb_array_elements(p_parts) with ordinality x(p, n) where x.n <= 200;
  update public.knowledge_documents set status = 'ready', notes = coalesce(p_notes, '{}') where asset_id = d.asset_id;
  perform app.finish_job(j.id, 'succeeded', null);
  return true;
end $$;
create function public.keep_document_parts(p_asset uuid, p_parts int[]) returns int language plpgsql security definer set search_path = '' as $$
declare d public.knowledge_documents := app.open_document(p_asset); v_name text; n_new int;
begin
  if d.status <> 'ready' then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended('documents:' || d.tenant_id, 0));
  select count(*) into n_new from public.document_parts where asset_id = d.asset_id and n = any (p_parts) and not kept;
  if n_new = 0 then raise exception 'NO_PARTS_CHOSEN'; end if;
  if (select count(*) from public.knowledge_facts where tenant_id = d.tenant_id) + n_new > 1000 then raise exception 'TOO_MANY_FACTS'; end if;
  select left(name, 200) into v_name from public.brand_assets where id = d.asset_id;
  insert into public.knowledge_facts (tenant_id, brand_id, kind, title, body, source, document_id, created_by, updated_by)
    select d.tenant_id, d.brand_id, p.kind, p.title, p.body, v_name, d.asset_id, auth.uid(), auth.uid() from public.document_parts p where p.asset_id = d.asset_id and p.n = any (p_parts) and not p.kept order by p.n;
  update public.document_parts set kept = true where asset_id = d.asset_id and n = any (p_parts);
  perform app.audit(d.tenant_id, 'document.kept', 'document', d.asset_id::text, jsonb_build_object('name', v_name, 'facts', n_new));
  return n_new;
end $$;
/* For when a price list is replaced: its facts go together. */
create function public.forget_document(p_asset uuid) returns int language plpgsql security definer set search_path = '' as $$
declare d public.knowledge_documents := app.open_document(p_asset); v int;
begin
  delete from public.knowledge_facts where document_id = d.asset_id; get diagnostics v = row_count;
  update public.document_parts set kept = false where asset_id = d.asset_id;
  perform app.audit(d.tenant_id, 'document.forgotten', 'document', d.asset_id::text, jsonb_build_object('facts', v));
  return v;
end $$;

-- ---------------------------------------------------------------- lead scores
create table public.lead_scores (
  tenant_id uuid not null, lead_id uuid not null,
  score smallint not null check (score between 0 and 100),
  scored_at timestamptz not null default now(),
  primary key (tenant_id, lead_id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index lead_scores_age_idx on public.lead_scores (scored_at);
/* The whole rule. Each line can be shown to the person who reads the score. */
create function app.lead_points(l public.leads) returns table (reason text, points int) language sql stable security definer set search_path = '' as $$
  with a as (select count(*) filter (where kind = 'enquiry') again, count(*) filter (where kind = 'meeting') met, count(*) filter (where kind = 'call') called, max(created_at) filter (where kind in ('created','enquiry')) asked from public.lead_activities where lead_id = l.id),
       s as (select x.sort_order > (select min(y.sort_order) from public.lead_stages y where y.tenant_id = l.tenant_id and y.kind = 'open') further from public.lead_stages x where x.id = l.stage_id),
       d as (select extract(epoch from now() - greatest(l.created_at, l.last_contact_at, a.asked)) / 86400 quiet from a)
  select v.reason, v.points from a, s, d, lateral (values
    ('start', 20, true),
    ('direct', 15, l.source in ('referral','walk_in','phone','whatsapp')),
    ('online', 10, l.source in ('form','website','meta_ads','google_ads')),
    ('again', 15, a.again > 0),
    ('met', 15, a.met > 0),
    ('called', 5, a.called > 0),
    ('further', 10, s.further),
    ('interest', 10, l.interest <> ''),
    ('value', 5, coalesce(l.value_minor, 0) > 0),
    ('agreed', 10, l.consent = 'granted'),
    ('reach', 5, l.phone_key is not null and l.email <> ''),
    ('fresh', 15, d.quiet <= 3),
    ('recent', 5, d.quiet > 3 and d.quiet <= 14),
    ('quiet', -20, d.quiet > 30)) v(reason, points, applies) where v.applies and l.consent <> 'declined'
$$;
/* Closed leads, and people who asked not to be contacted, have no score. */
create function app.score_lead(p_lead uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads;
begin
  select x.* into l from public.leads x join public.lead_stages s on s.id = x.stage_id where x.id = p_lead and s.kind = 'open' and x.consent <> 'declined';
  if not found then delete from public.lead_scores where lead_id = p_lead; return; end if;
  insert into public.lead_scores (tenant_id, lead_id, score) values (l.tenant_id, l.id, (select least(100, greatest(0, sum(points))) from app.lead_points(l)))
    on conflict (tenant_id, lead_id) do update set score = excluded.score, scored_at = now();
end $$;
create function app.score_changed_lead() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.score_lead(case when tg_table_name = 'leads' then (to_jsonb(new) ->> 'id')::uuid else (to_jsonb(new) ->> 'lead_id')::uuid end); return null; end $$;
create trigger leads_score after insert or update on public.leads for each row execute function app.score_changed_lead();
create trigger lead_activities_score after insert on public.lead_activities for each row when (new.kind in ('created','enquiry','meeting','call')) execute function app.score_changed_lead();
/* Scores fall as leads go quiet, so each is worked out again once a day. */
create function public.run_lead_scores() returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select lead_id from public.lead_scores where scored_at < now() - interval '1 day' order by scored_at limit 2000 for update skip locked loop perform app.score_lead(r.lead_id); n := n + 1; end loop;
  return n;
end $$;
/* Why a lead has its score. Only for someone who can see the lead. */
create function public.why_lead_score(p_lead uuid) returns table (reason text, points int) language plpgsql stable security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.lead_scores where lead_id = p_lead) then return; end if; -- row level security decides
  return query select * from app.points_for(p_lead);
end $$;
create function app.points_for(p_lead uuid) returns table (reason text, points int) language sql stable security definer set search_path = '' as $$
  select p.reason, p.points from public.leads l, lateral app.lead_points(l) p where l.id = p_lead
    and (l.brand_id = any (app.lead_brands(true)) or (l.assigned_to = auth.uid() and l.brand_id = any (app.lead_brands(false)))) order by p.points desc
$$;
select app.score_lead(id) from public.leads;

-- ---------------------------------------------------------------- the queue
-- Changed from the support assistant version: reading documents.
CREATE OR REPLACE FUNCTION app.finish_job(p_job uuid, p_status text, p_error text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.ai_jobs;
begin
  update public.ai_jobs set status = p_status, error = p_error, finished_at = now(), lock_token = null, locked_until = null
    where id = p_job and status in ('queued','running') returning * into j;
  if not found then return; end if;
  if p_status <> 'succeeded' then
    if j.reservation_id is not null then perform public.release_usage(j.reservation_id); end if; -- website checks reserve nothing
    if j.kind = 'poster.generate' then
      update public.designs set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    elsif j.kind = 'site.check' then
      update public.site_checks set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error, finished_at = now() where id = j.entity_id and status = 'running';
    elsif j.kind = 'command.plan' then
      update public.commands set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error where id = j.entity_id and status = 'planning';
    elsif j.kind = 'whatsapp.reply' then
      if p_status = 'failed' and exists (select 1 from public.whatsapp_chats c where c.id = j.entity_id and c.waiting and app.chat_mode(c) = 'ai') then perform app.hand_over(j.entity_id, 'failed'); end if;
    elsif j.kind = 'call.turn' then
      if p_status = 'failed' and exists (select 1 from public.voice_calls c where c.id = j.entity_id and c.status = 'live' and c.waiting) then perform app.call_turn_by_rules(j.entity_id); end if;
    elsif j.kind = 'help.answer' then
      perform app.help_without_ai(j.entity_id);
    elsif j.kind = 'document.read' then
      update public.knowledge_documents set status = 'failed', failure = left(coalesce(p_error, ''), 200) where asset_id = j.entity_id and status = 'reading';
    elsif j.kind = 'ads.write' then
      -- The customer's own words are already in the plan, so there is always something to edit.
      update public.ad_plans set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
    elsif j.kind = 'video.write' then
      update public.videos set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
    elsif j.kind = 'video.render' then
      if (select video_reservation_id from public.video_renders where id = j.entity_id) is not null then perform public.release_usage((select video_reservation_id from public.video_renders where id = j.entity_id)); end if;
      update public.video_renders set status = case when p_status = 'cancelled' then 'cancelled' else 'failed' end, failure = p_error, finished_at = now() where id = j.entity_id and status = 'making';
    else
      update public.social_posts set failure = p_error,
        status = case when current_version_id is not null then 'draft' when p_status = 'cancelled' then 'cancelled' else 'failed' end
        where id = j.entity_id and status = 'generating';
    end if;
  end if;
end $function$;
CREATE OR REPLACE FUNCTION public.claim_ai_job(p_worker text, p_lease_seconds integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.ai_jobs; r record; v_busy text[];
begin
  -- A worker that died holds a lease that runs out. Its job is retried, then given up and refunded.
  for r in select * from public.ai_jobs where status = 'running' and locked_until < now() for update skip locked loop
    if r.attempts >= r.max_attempts then perform app.finish_job(r.id, 'failed', 'worker_lost');
    else update public.ai_jobs set status = 'queued', lock_token = null, locked_until = null where id = r.id; end if;
  end loop;
  for r in select * from public.ai_jobs where status = 'queued' and created_at < now() - case when kind in ('call.turn','help.answer') then interval '1 minute' when kind = 'whatsapp.reply' then interval '10 minutes' else interval '12 hours' end for update skip locked loop
    perform app.finish_job(r.id, 'failed', 'timed_out');
  end loop;
  -- Website checks take minutes and videos take most of a machine. One of each per worker at a time, so posters and captions never wait behind them.
  select coalesce(array_agg(x.kind), '{}') into v_busy from (select kind from public.ai_jobs where kind in ('site.check','video.render') and status = 'running' group by kind
    having count(*) >= greatest(1, (select count(*) from public.ai_workers where last_seen_at > now() - interval '2 minutes'))) x;
  loop
    select * into j from public.ai_jobs where status = 'queued' and run_after <= now() and kind <> all (v_busy) order by (kind = 'call.turn') desc, (kind = 'help.answer') desc, (kind = 'whatsapp.reply') desc, run_after, created_at for update skip locked limit 1;
    if not found then return null; end if;
    exit when j.kind = 'help.answer'; -- help is for everyone, also while a workspace is unpaid
    exit when j.kind = 'document.read' and (app.feature_access(j.tenant_id, 'module.command_center') or app.feature_access(j.tenant_id, 'module.whatsapp') or app.feature_access(j.tenant_id, 'module.voice'));
    exit when j.kind <> 'document.read' and app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'call.turn' then 'module.voice' when 'ads.write' then 'module.' || (j.input ->> 'platform') when 'video.write' then 'module.video_studio' when 'video.render' then 'module.video_studio' else 'module.poster_design' end);
    perform app.finish_job(j.id, 'failed', 'subscription_inactive');
  end loop;
  update public.ai_jobs set status = 'running', attempts = attempts + 1, locked_by = p_worker, lock_token = gen_random_uuid(),
    input = case when kind = 'whatsapp.reply' then jsonb_build_object('upto', (select last_in_id from public.whatsapp_chats where id = entity_id)) else input end,
    locked_until = now() + make_interval(secs => p_lease_seconds) where id = j.id returning * into j;
  return jsonb_build_object(
    'id', j.id, 'token', j.lock_token, 'kind', j.kind, 'attempt', j.attempts, 'tenant_id', j.tenant_id, 'input', j.input,
    'brand', (select jsonb_build_object('id', b.id, 'name', b.name, 'description', b.description, 'website', b.website, 'tone', b.tone_of_voice,
                'guide', jsonb_build_object('sells', b.sells, 'audience', b.audience, 'strengths', b.strengths, 'words_to_use', b.words_to_use, 'words_to_avoid', b.words_to_avoid, 'rules', b.rules),
                'primary', b.primary_color, 'secondary', b.secondary_color) from public.brands b where b.id = j.brand_id),
    'business', (select jsonb_build_object('category', t.business_category, 'profile', t.business_profile) from public.tenants t where t.id = j.tenant_id),
    'logo', (select jsonb_build_object('id', a.id, 'width', a.width, 'height', a.height, 'path', a.storage_path) from public.brand_assets a
             where a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.kind = 'logo' order by a.created_at desc limit 1),
    'photo', (select jsonb_build_object('id', a.id, 'width', a.width, 'height', a.height, 'path', a.storage_path) from public.brand_assets a
             where a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.kind = 'photo' and a.id::text = j.input -> 'brief' ->> 'photoId'),
    -- Everything a video is made from, with where the finished file goes.
    'media', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'mime', a.mime, 'path', a.storage_path)), '[]') from public.brand_assets a
             where j.kind = 'video.render' and a.tenant_id = j.tenant_id and a.brand_id = j.brand_id and a.status = 'ready' and a.id = any (app.video_assets(j.input -> 'document'))),
    'save_to', (select vr.storage_path from public.video_renders vr where j.kind = 'video.render' and vr.id = j.entity_id),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'name', c.name, 'max', c.max_length) order by c.sort_order), '[]')
             from public.social_channels c where j.input -> 'channels' ? c.key),
    'facts', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'title', f.title, 'body', f.body)), '[]') from public.commands c join public.knowledge_facts f on f.id = any (c.fact_ids) where j.kind = 'command.plan' and c.id = j.entity_id),
    -- The last messages, without the customer's name or number, and the facts that share words with what they last asked.
    'chat', case when j.kind = 'whatsapp.reply' then jsonb_build_object(
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('from', case author when 'customer' then 'customer' when 'person' then 'team' else 'assistant' end, 'text', left(body, 1000)) order by id), '[]')
        from (select * from public.whatsapp_messages where chat_id = j.entity_id and author <> 'note' and kind = 'text' order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.chat_facts(j.entity_id)))) end,
    -- What was said, and the question the caller may be answering. Never who they are.
    'call', (select jsonb_build_object('question', c.questions[c.step], 'language', c.language,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('from', m.who, 'text', m.body) order by m.id), '[]') from (select * from public.voice_lines where call_id = c.id order by id desc limit 12) m),
      'facts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'body', f.body)), '[]') from public.knowledge_facts f where f.id = any (app.call_facts(c)))) from public.voice_calls c where j.kind = 'call.turn' and c.id = j.entity_id),
    -- Only the question, the one before it, and published articles. Nothing about the company or the person.
    'help', (select jsonb_build_object('question', h.question,
      'before', (select jsonb_build_object('question', b.question, 'answer', b.answer) from public.help_questions b where b.id = h.follows),
      'articles', (select coalesce(jsonb_agg(jsonb_build_object('slug', a.slug, 'title', a.title, 'body', a.body) order by x.n), '[]') from jsonb_array_elements_text(j.input -> 'articles') with ordinality x(slug, n) join public.help_articles a on a.slug = x.slug and a.is_published))
      from public.help_questions h where j.kind = 'help.answer' and h.id = j.entity_id),
    'document', (select jsonb_build_object('path', a.storage_path, 'mime', a.mime, 'name', a.name) from public.brand_assets a where j.kind = 'document.read' and a.id = j.entity_id and a.status = 'ready'),
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'document.read' and (j.kind <> 'command.plan' or j.reservation_id is not null)));
end $function$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['knowledge_documents','document_parts','lead_scores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('open_document','lead_points','score_lead','score_changed_lead','points_for'))
       or (n.nspname = 'public' and p.proname in ('read_document','complete_document','keep_document_parts','forget_document','run_lead_scores','why_lead_score')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname in ('read_document','keep_document_parts','forget_document','why_lead_score','points_for') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
create policy knowledge_documents_read on public.knowledge_documents for select to authenticated using (app.can(tenant_id, 'brands.edit', brand_id) or app.has_support_access(tenant_id));
create policy document_parts_read on public.document_parts for select to authenticated using (exists (select 1 from public.knowledge_documents d where d.asset_id = document_parts.asset_id));
create policy lead_scores_read on public.lead_scores for select to authenticated using (exists (select 1 from public.leads l where l.id = lead_id));

insert into public.help_articles (slug, section, title, summary, body, sort_order, is_published) values
('read-a-document', 'guides', 'Use a price list or brochure for answers', 'Upload a document and keep the parts that are right as facts.', $a$Open Facts from AI Command Center, AI WhatsApp Chatbot or AI Voice Calling, then choose Add from a document.

1. Upload a PDF, Word, Excel, CSV or text file up to 20 MB, or choose one from your media library.
2. We split its words into parts. It uses no AI credits.
3. Read the parts. Tick the ones that are right and press Keep as facts.

Nothing in a document is used for answers until you keep it. You can edit a fact afterwards.

## When a price list changes

Open the old document and press Remove its facts. Then upload the new one.

## If we can’t read it

Scanned pages are pictures, and we can’t read words in pictures yet. Use the original file, or type the facts yourself. Hidden rows, columns and sheets in Excel are left out.

Don’t upload documents with customers’ personal details, passwords or bank details.$a$, 4, true),
('lead-scores', 'guides', 'Know which lead to call first', 'How Hot, Warm and Cold are worked out.', $a$Each open lead gets a score from 0 to 100. Hot is 70 or more, Warm is 40 to 69, and Cold is below 40.

The score comes from fixed rules, not from AI. A lead scores more when the person came to you directly, asked again, met you, said what they want, or agreed to be contacted. It falls when nobody has spoken to them for a month. Open a lead to see every reason and its points.

To see the best ones first, open Leads, then List, and choose Hot under Score.

Closed leads and people who asked not to be contacted have no score. The score is a guide for your day, not a promise that someone will buy.$a$, 5, true)
on conflict (slug) do nothing;
