-- The support assistant: a question in the workspace, answered from the published help articles and nothing else.
-- It costs customers nothing, so it is limited by count. Without AI it shows the articles that match.

create table public.help_questions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  follows uuid references public.help_questions (id) on delete set null, -- the question before it in the same conversation
  question text not null check (length(question) between 3 and 500),
  status text not null default 'thinking' check (status in ('thinking','answered','articles','none')), -- articles: no answer, but these may help
  answer text not null default '' check (length(answer) <= 2000),
  articles text[] not null default '{}', -- slugs: behind the answer, or worth reading
  made_with text,
  helpful boolean,
  ticket_id uuid references public.support_tickets (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status = 'answered') = (answer <> ''))
);
create index help_questions_mine_idx on public.help_questions (tenant_id, asked_by, created_at desc);
create index help_questions_day_idx on public.help_questions (created_at desc);
create unique index help_questions_follows_idx on public.help_questions (follows); -- a conversation is one line, and a double click is one question
create trigger help_questions_lock_tenant before update on public.help_questions for each row execute function app.lock_tenant_id();
alter table public.help_questions enable row level security;
-- Only whoever asked. Managers don't read what their team didn't know.
create policy help_questions_read on public.help_questions for select to authenticated using (asked_by = (select auth.uid()) and app.is_member(tenant_id));
revoke all on public.help_questions from anon, authenticated;
grant select on public.help_questions to authenticated;
grant all on public.help_questions to service_role;

alter table public.ai_jobs drop constraint ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','site.check','command.plan','whatsapp.reply','ads.write','video.write','video.render','call.turn','help.answer'));
-- Our own cost, so it has a ceiling. Beyond it the matching articles are shown.
insert into public.platform_settings (key, value, is_public) values ('help_assistant', '{"person_per_day":20,"company_per_day":60}', false) on conflict (key) do nothing;

/* Published articles that share words with the question, best first. */
create function app.help_for(p_text text) returns text[] language sql stable security definer set search_path = '' as $$
  with q as (select string_agg('''' || replace(replace(x.lexeme, '\', '\\'), '''', '''''') || '''', ' | ')::tsquery t from unnest(to_tsvector('english', p_text)) x)
  select coalesce(array_agg(slug order by r desc, slug), '{}') from (
    select a.slug, ts_rank(w.words, q.t) r from public.help_articles a, q,
      lateral (select setweight(to_tsvector('english', a.title), 'A') || setweight(to_tsvector('english', a.summary), 'B') || setweight(to_tsvector('english', a.body), 'D') words) w
    where a.is_published and w.words @@ q.t order by r desc, a.slug limit 6) x
$$;
/* What the assistant reads. A question in another language shares no words with English articles, so then it gets all that fit. */
create function app.help_to_read(p_found text[]) returns text[] language sql stable security definer set search_path = '' as $$
  select case when p_found <> '{}' then p_found else coalesce((select array_agg(slug order by sort_order, slug) from (
    select slug, sort_order, sum(length(body)) over (order by sort_order, slug) size from public.help_articles where is_published) x where size <= 24000), '{}') end
$$;
create function app.help_without_ai(p_question uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.help_questions; v text[];
begin
  select * into h from public.help_questions where id = p_question and status = 'thinking' for update; if not found then return; end if;
  v := (app.help_for(h.question))[1:3];
  -- "And then?" only makes sense with the question before it. A new subject doesn't need it.
  if v = '{}' and h.follows is not null then v := (app.help_for((select question from public.help_questions where id = h.follows)))[1:3]; end if;
  update public.help_questions set status = case when v = '{}' then 'none' else 'articles' end, articles = v, made_with = 'none' where id = h.id;
end $$;

/* Anyone in the workspace, also while it is suspended or unpaid. */
create function public.ask_help(p_tenant uuid, p_question text, p_follows uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare b public.help_questions; v_text text := trim(coalesce(p_question, '')); v uuid; v_read text[];
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  if length(v_text) not between 3 and 500 then raise exception 'INVALID_HELP_QUESTION'; end if;
  if p_follows is not null then
    select * into b from public.help_questions where id = p_follows and tenant_id = p_tenant and asked_by = auth.uid() for update;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if exists (select 1 from public.help_questions where follows = b.id) then raise exception 'HELP_MOVED_ON'; end if;
    if b.status = 'thinking' then
      if b.created_at > now() - interval '45 seconds' then raise exception 'HELP_THINKING'; end if;
      perform app.finish_job(j.id, 'cancelled', 'too_slow') from public.ai_jobs j where j.entity_id = b.id and j.kind = 'help.answer' and j.status in ('queued','running');
    end if;
  end if;
  if not public.check_rate_limit('help:' || auth.uid(), 40, 3600) then raise exception 'TOO_MANY_HELP_QUESTIONS'; end if;
  insert into public.help_questions (tenant_id, asked_by, follows, question) values (p_tenant, auth.uid(), p_follows, v_text) returning id into v;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':help', 0));
  v_read := app.help_to_read(app.help_for(v_text || ' ' || coalesce(b.question, '')));
  if v_read <> '{}' and exists (select 1 from app.usable_providers(p_tenant))
     and (select count(*) filter (where created_by = auth.uid()) < app.setting('help_assistant', 'person_per_day')::int and count(*) < app.setting('help_assistant', 'company_per_day')::int
          from public.ai_jobs where tenant_id = p_tenant and kind = 'help.answer' and created_at > now() - interval '1 day') then
    insert into public.ai_jobs (tenant_id, kind, entity_id, input, idempotency_key, created_by) values (p_tenant, 'help.answer', v, jsonb_build_object('articles', v_read), 'help:' || v, auth.uid());
  else perform app.help_without_ai(v); end if;
  return v;
end $$;
create function app.open_my_question(p_question uuid) returns public.help_questions language plpgsql security definer set search_path = '' as $$
declare h public.help_questions;
begin
  select * into h from public.help_questions where id = p_question and asked_by = auth.uid() for update;
  if not found or not app.is_member(h.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return h;
end $$;
create function public.rate_help(p_question uuid, p_helpful boolean) returns void language plpgsql security definer set search_path = '' as $$
declare h public.help_questions := app.open_my_question(p_question);
begin
  if h.status <> 'answered' or p_helpful is null then raise exception 'INVALID_HELP_QUESTION'; end if;
  update public.help_questions set helpful = p_helpful where id = h.id;
end $$;
/* Remembers which ticket a question became. */
create function public.link_help_ticket(p_question uuid, p_ticket uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.help_questions := app.open_my_question(p_question);
begin
  if not exists (select 1 from public.support_tickets where id = p_ticket and tenant_id = h.tenant_id and created_by = auth.uid()) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update public.help_questions set ticket_id = p_ticket where id = h.id;
end $$;
/* The worker's answer. An answer with no article behind it is thrown away here as well. */
create function public.complete_help_answer(p_job uuid, p_token uuid, p_answer text, p_articles text[], p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; v_text text := trim(coalesce(p_answer, '')); v text[];
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'help.answer' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  select coalesce(array_agg(a.slug order by a.sort_order, a.slug), '{}') into v from public.help_articles a where a.slug = any (p_articles) and a.is_published and j.input -> 'articles' ? a.slug;
  if v_text = '' or length(v_text) > 2000 or v = '{}' then perform app.help_without_ai(j.entity_id);
  else update public.help_questions set status = 'answered', answer = v_text, articles = v, made_with = p_made_with where id = j.entity_id and status = 'thinking'; end if;
  perform app.finish_job(j.id, 'succeeded', null);
  return true;
end $$;
/* What the articles don't cover yet, for whoever writes them. Without the company or the person. */
create function public.admin_help_gaps() returns table (question text, status text, asked_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('help.manage');
  -- Without AI, articles are all anyone gets, so those questions say nothing about what is missing.
  return query select h.question, case when h.helpful = false then 'unhelpful' else h.status end, h.created_at from public.help_questions h
    where h.created_at > now() - interval '30 days' and (h.status = 'none' or h.helpful = false
      or (h.status = 'articles' and exists (select 1 from public.ai_jobs j where j.entity_id = h.id and j.kind = 'help.answer' and j.status = 'succeeded'))) order by h.created_at desc limit 50;
end $$;


-- ---------------------------------------------------------------- changed from the support version: old questions are deleted
create or replace function public.run_support() returns int language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets; n int := 0;
begin
  for t in select * from public.support_tickets where status = 'solved' and solved_at < now() - interval '7 days' order by solved_at limit 500 for update skip locked loop
    perform app.add_support_message(t, 'event', '', '{"status":"closed","by":"system"}'); update public.support_tickets set status = 'closed' where id = t.id; n := n + 1;
  end loop;
  for t in select * from public.support_tickets where status = 'open' and reply_due_at < now() and overdue_told_at is null order by reply_due_at limit 200 for update skip locked loop
    update public.support_tickets set overdue_told_at = now() where id = t.id; perform app.email_support(t, 'support_late', 'support-late:' || t.id || ':' || extract(epoch from t.reply_due_at)::bigint); n := n + 1;
  end loop;
  delete from public.help_questions where created_at < now() - interval '90 days';
  return n;
end $$;

-- ---------------------------------------------------------------- changed from the voice version: help questions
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
end $function$
;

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
    exit when app.feature_access(j.tenant_id, case j.kind when 'post.write' then 'module.social' when 'site.check' then 'module.seo' when 'command.plan' then 'module.command_center' when 'whatsapp.reply' then 'module.whatsapp' when 'call.turn' then 'module.voice' when 'ads.write' then 'module.' || (j.input ->> 'platform') when 'video.write' then 'module.video_studio' when 'video.render' then 'module.video_studio' else 'module.poster_design' end);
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
    -- A request with no credit held for it is planned by rules, so no model may be paid for it.
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'kind', p.kind, 'model', p.model)), '[]') from app.usable_providers(j.tenant_id) p where j.kind <> 'command.plan' or j.reservation_id is not null));
end $function$
;


do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname in ('help_for','help_to_read','help_without_ai','ask_help','open_my_question','rate_help','link_help_ticket','complete_help_answer','admin_help_gaps') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'complete_help_answer' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- Only where nobody has edited it.
update public.help_articles set title = 'Get help', summary = 'Ask a question, or open a ticket and follow the conversation.', version = 2,
  body = replace(body, '## Open a ticket', '## Ask a question first

Open Help and support and type your question. The support assistant answers from these help articles and shows which ones it used. When it can’t answer, it lists articles that may help. Ask our team is always there, and brings your question along.

It can’t see your workspace, and it doesn’t use your AI credits. Only you can see your conversations. Our team reads questions the articles didn’t answer, without your name or company, to write better ones. Questions are deleted after 90 days.

## Open a ticket') where slug = 'get-help' and version = 1;
