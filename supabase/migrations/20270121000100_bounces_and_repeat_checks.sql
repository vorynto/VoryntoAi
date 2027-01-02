-- What an email service tells us after an email was accepted, and website checks that repeat by themselves.

-- ---------------------------------------------------------------- bounces and spam complaints that arrive later
alter table public.email_blocks drop constraint email_blocks_reason_check, add constraint email_blocks_reason_check check (reason in ('unsubscribed','bounced','declined','asked','complained'));
alter table public.email_messages add column complained_at timestamptz;
grant select (complained_at) on public.email_messages to authenticated;

/* A list full of dead addresses, or of people who never agreed, harms everyone who sends from here. So it stops by itself.
   Mail providers start blocking a sender at about 3 complaints in 1,000. */
create function app.pause_bad_email(p_email uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_done int; v_bad int; v_spam int; v_why text;
begin
  select count(*) filter (where status in ('sent','bounced','failed')), count(*) filter (where status in ('bounced','failed')), count(complained_at) into v_done, v_bad, v_spam from public.email_messages where email_id = p_email and not is_test;
  v_why := case when v_spam >= 3 and v_spam * 1000 > v_done * 3 then 'too_many_complaints' when v_bad >= 10 and v_bad * 10 > v_done then 'too_many_bounces' end;
  if v_why is not null then update public.emails set status = 'paused', failure = v_why where id = p_email and (status = 'sending' or follow_up and status = 'approved'); end if;
end $$;
create or replace function public.finish_email_message(p_message uuid, p_outcome text, p_error text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; e public.emails;
begin
  select * into m from public.email_messages where id = p_message and status = 'sending' for update;
  if not found then return; end if;
  if p_outcome = 'sent' then update public.email_messages set status = 'sent', sent_at = now(), error = null where id = m.id; return; end if;
  if p_outcome = 'retry' and m.attempts < 5 then update public.email_messages set status = 'queued', error = left(p_error, 200), send_after = now() + make_interval(secs => 30 * (4 ^ m.attempts)::int) where id = m.id; return; end if;
  update public.email_messages set status = case when p_outcome = 'bounced' then 'bounced' else 'failed' end, error = left(coalesce(p_error, 'unknown'), 200) where id = m.id;
  if m.is_test then return; end if;
  select * into e from public.emails where id = m.email_id for update;
  if p_outcome = 'bounced' then perform app.stop_emails(m.tenant_id, e.brand_id, m.recipient, 'bounced'); end if;
  perform app.pause_bad_email(e.id);
end $$;
/* Safe to call twice. True when the message is ours. */
create function public.email_feedback(p_message uuid, p_kind text) returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; e public.emails;
begin
  if p_kind is null or p_kind not in ('bounced','complained') then raise exception 'INVALID_FEEDBACK'; end if;
  select * into m from public.email_messages where id = p_message for update;
  if not found then return false; end if;
  if m.is_test then return true; end if;
  select * into e from public.emails where id = m.email_id for update;
  -- The news can overtake the worker's own note that it was sent.
  if p_kind = 'bounced' then update public.email_messages set status = 'bounced', error = 'later' where id = m.id and status in ('sending','sent','failed');
  else update public.email_messages set complained_at = coalesce(complained_at, now()) where id = m.id; end if;
  perform app.stop_emails(m.tenant_id, e.brand_id, m.recipient, p_kind); perform app.pause_bad_email(e.id);
  return true;
end $$;

-- ---------------------------------------------------------------- website checks that repeat
alter table public.sites add column repeats text check (repeats in ('week','month')), add column next_check_at timestamptz, add column repeats_by uuid references public.profiles (id) on delete set null;
alter table public.site_checks add column by_itself boolean not null default false;
create index sites_next_check_idx on public.sites (next_check_at) where next_check_at is not null;
alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check check (kind in ('lead','task','approval','post','billing','automation','support','chat','site'));
alter table public.notification_settings drop constraint notification_settings_kind_check, add constraint notification_settings_kind_check check (kind in ('lead','task','approval','post','automation','support','chat','site'));

/* p_repeats null: only when someone asks. */
create function public.repeat_site_check(p_site uuid, p_repeats text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sites := app.open_site(p_site);
begin
  if p_repeats is not null and p_repeats not in ('week','month') then raise exception 'INVALID_SITE'; end if;
  update public.sites set repeats = p_repeats, repeats_by = case when p_repeats is not null then auth.uid() end, next_check_at = now() + ('1 ' || p_repeats)::interval where id = s.id;
  perform app.audit(s.tenant_id, 'site.repeats', 'site', s.id::text, jsonb_build_object('url', s.url, 'every', p_repeats));
end $$;
/* Starts the checks that are due. One that can't start now is tried again on the next run. */
create function public.run_site_checks() returns int language plpgsql security definer set search_path = '' as $$
declare s public.sites; v uuid; n int := 0;
begin
  for s in select x.* from public.sites x join public.brands b on b.id = x.brand_id and b.status = 'active' where x.next_check_at <= now() and app.feature_access(x.tenant_id, 'module.seo') order by x.next_check_at limit 20 for update of x skip locked loop
    perform pg_advisory_xact_lock(hashtextextended(s.tenant_id::text || ':ai_jobs', 0));
    continue when exists (select 1 from public.site_checks where site_id = s.id and status = 'running')
      or (select count(*) from public.ai_jobs where tenant_id = s.tenant_id and kind = 'site.check' and created_at > now() - interval '1 day') >= app.setting('site_checks', 'per_day')::int
      or (select count(*) from public.ai_jobs where tenant_id = s.tenant_id and status in ('queued','running')) >= 5;
    insert into public.site_checks (tenant_id, site_id, topics, created_by, by_itself) values (s.tenant_id, s.id, s.topics, s.repeats_by, true) returning id into v;
    insert into public.ai_jobs (tenant_id, brand_id, kind, entity_id, input, idempotency_key, created_by)
      values (s.tenant_id, s.brand_id, 'site.check', v, jsonb_build_object('url', s.url, 'topics', s.topics, 'pages', app.setting('site_checks', 'pages')::int), 'site-check:' || v, s.repeats_by);
    update public.sites set next_check_at = now() + ('1 ' || s.repeats)::interval where id = s.id;
    n := n + 1;
  end loop;
  return n;
end $$;
/* Tells whoever turned repeating on, and only about urgent things the check before didn't have. */
create function app.tell_site(p_check uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.site_checks; s public.sites; v_before uuid; n int;
begin
  select * into c from public.site_checks where id = p_check; select * into s from public.sites where id = c.site_id;
  select id into v_before from public.site_checks where site_id = c.site_id and status = 'done' and id <> c.id order by created_at desc limit 1;
  select count(*) into n from public.site_issues i where i.check_id = c.id and i.severity = 'high' and not exists (select 1 from public.site_issues b where b.check_id = v_before and b.code = i.code)
    and not exists (select 1 from public.site_issue_marks k where k.site_id = c.site_id and k.code = i.code and k.hidden);
  if n > 0 then perform app.notify(c.tenant_id, s.repeats_by, 'site', 'site_problems', 'site-check:' || c.id, jsonb_build_object('site', s.id, 'address', regexp_replace(s.url, '^https?://(www\.)?', ''), 'count', n), 'site_problems', null); end if;
end $$;
do $do$ declare d text; was text := $a$  perform app.finish_job(j.id, 'succeeded', null);$a$; begin
  d := replace(pg_get_functiondef('public.complete_site_check(uuid,uuid,jsonb)'::regprocedure), chr(13), '');
  if (length(d) - length(replace(d, was, ''))) / length(was) <> 1 then raise exception 'edit does not fit'; end if;
  execute replace(d, was, $b$  if c.by_itself then perform app.tell_site(c.id); end if;
$b$ || was);
end $do$;

-- ---------------------------------------------------------------- access
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'app' and p.proname in ('pause_bad_email','tell_site')) or (n.nspname = 'public' and p.proname in ('email_feedback','repeat_site_check','run_site_checks')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname = 'repeat_site_check' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
