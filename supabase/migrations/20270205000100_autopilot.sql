-- Controlled autopilot for social posts: it plans, writes and, when allowed, approves posts inside limits a person set.
-- It acts with the permissions of whoever switched it on, and stops when they lose them. Ads, emails and videos always need a person.
create table public.autopilots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null unique,
  about text not null check (length(about) between 5 and 1000),
  weekdays int[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]),
  at_time time not null,
  channels text[] not null check (cardinality(channels) between 1 and 10),
  language text not null check (language ~ '^[a-z]{2,3}$'),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 4000),
  use_photos boolean not null default false,
  approves boolean not null default false,       -- false: every post waits for a person
  blocked_words text[] not null default '{}' check (cardinality(blocked_words) <= 50),
  is_on boolean not null default false,
  turned_on_by uuid references public.profiles (id) on delete set null,
  turned_on_at timestamptz,
  planned_to date,
  stopped_why text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index autopilots_due_idx on public.autopilots (checked_at) where is_on;
create index autopilots_person_idx on public.autopilots (turned_on_by);
create trigger autopilots_touch before update on public.autopilots for each row execute function app.touch_updated_at();
create trigger autopilots_lock_tenant before update on public.autopilots for each row execute function app.lock_tenant_id();
alter table public.post_plans add column autopilot_id uuid references public.autopilots (id) on delete set null;
create index post_plans_autopilot_idx on public.post_plans (autopilot_id) where autopilot_id is not null;
alter table public.social_posts add column autopilot_id uuid references public.autopilots (id) on delete set null,
  add column autopilot text check (autopilot in ('working','approved','asked','held','left')), -- left: a person took it over
  add column autopilot_why text;
create index social_posts_autopilot_idx on public.social_posts (autopilot_id, autopilot) where autopilot_id is not null;
alter table public.approvals add column sent_by_autopilot boolean not null default false, add column decided_by_autopilot boolean not null default false;

create function public.save_autopilot(p_tenant uuid, p_brand uuid, p_about text, p_weekdays int[], p_time time, p_channels text[], p_language text, p_details jsonb, p_photos boolean, p_approves boolean, p_blocked text[], p_on boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_words text[] := array(select distinct left(lower(trim(x)), 60) from unnest(coalesce(p_blocked, '{}')) x where trim(x) <> '');
begin
  perform app.require_brand(p_tenant, 'social.edit', p_brand); perform app.require_brand(p_tenant, 'approvals.decide', p_brand);
  if not app.feature_access(p_tenant, 'controlled_autopilot') then raise exception 'FEATURE_LOCKED:controlled_autopilot' using errcode = '42501'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if length(trim(coalesce(p_about, ''))) not between 5 and 1000 then raise exception 'INVALID_POST_BRIEF'; end if;
  if coalesce(cardinality(p_channels), 0) = 0 then raise exception 'CHANNEL_REQUIRED'; end if;
  if (select count(distinct c) from unnest(p_channels) c join public.social_channels s on s.key = c) <> cardinality(p_channels) or coalesce(p_language, '') !~ '^[a-z]{2,3}$' then raise exception 'INVALID_POST'; end if;
  if p_time is null or coalesce(cardinality(p_weekdays), 0) = 0 or not p_weekdays <@ array[1,2,3,4,5,6,7] then raise exception 'NO_PLAN_DAYS'; end if;
  if cardinality(v_words) > 50 then raise exception 'TOO_MANY_WORDS'; end if;
  insert into public.autopilots as a (tenant_id, brand_id, about, weekdays, at_time, channels, language, details, use_photos, approves, blocked_words, is_on, turned_on_by, turned_on_at)
    values (p_tenant, p_brand, trim(p_about), array(select distinct d from unnest(p_weekdays) d order by d), p_time, p_channels, p_language,
      jsonb_build_object('phone', left(trim(coalesce(p_details ->> 'phone', '')), 40), 'website', left(trim(coalesce(p_details ->> 'website', '')), 120), 'hashtags', left(trim(coalesce(p_details ->> 'hashtags', '')), 200)),
      coalesce(p_photos, false), coalesce(p_approves, false), v_words, coalesce(p_on, false), auth.uid(), case when p_on then now() end)
  on conflict (brand_id) do update set about = excluded.about, weekdays = excluded.weekdays, at_time = excluded.at_time, channels = excluded.channels, language = excluded.language, details = excluded.details,
    use_photos = excluded.use_photos, approves = excluded.approves, blocked_words = excluded.blocked_words, is_on = a.is_on or excluded.is_on, turned_on_by = excluded.turned_on_by,
    turned_on_at = case when a.is_on then a.turned_on_at else excluded.turned_on_at end, stopped_why = case when a.is_on or excluded.is_on then null else a.stopped_why end, checked_at = null
  returning id into v;
  perform app.audit(p_tenant, case when p_on then 'autopilot.on' else 'autopilot.saved' end, 'autopilot', v::text, jsonb_build_object('approves', coalesce(p_approves, false), 'channels', p_channels, 'days', p_weekdays));
  return v;
end $$;

/* Stops at once. What it approved and hasn't gone out goes back to draft. Nothing already posted changes. */
create function app.halt_autopilot(p_autopilot uuid, p_why text) returns int language plpgsql security definer set search_path = '' as $$
declare a public.autopilots; r record; p public.social_posts; n int := 0;
begin
  select * into a from public.autopilots where id = p_autopilot for update;
  update public.autopilots set is_on = false, stopped_why = p_why, planned_to = null where id = a.id;
  -- Job before plan, the same order the worker uses.
  perform app.finish_job(j.id, 'cancelled', 'cancelled') from (select id from public.ai_jobs where kind = 'post.plan' and status in ('queued','running') and entity_id in (select id from public.post_plans where autopilot_id = a.id) for update) j;
  for r in select id from public.post_plans where autopilot_id = a.id and status in ('planning','ready') order by id for update loop
    update public.post_plan_items set status = 'skipped', decided_by = auth.uid(), decided_at = now() where plan_id = r.id and status = 'proposed';
    update public.post_plans set version = version + 1, status = case when exists (select 1 from public.post_plan_items where plan_id = r.id and status = 'done') then 'done' else 'cancelled' end where id = r.id;
  end loop;
  for r in select id from public.social_posts where autopilot_id = a.id and autopilot in ('working','approved') order by id loop
    select * into p from public.social_posts where id = r.id for update; continue when p.autopilot not in ('working','approved');
    if p.autopilot = 'working' then update public.social_posts set autopilot = 'left' where id = p.id;
    elsif p.status = 'approved' and not exists (select 1 from public.social_deliveries where post_id = p.id and (status <> 'pending' or state <> 'idle')) then
      perform app.reopen_post(p); update public.social_posts set status = 'draft', autopilot = 'left' where id = p.id; n := n + 1;
    end if;
  end loop;
  perform app.audit(a.tenant_id, 'autopilot.stopped', 'autopilot', a.id::text, jsonb_build_object('why', p_why, 'returned', n));
  return n;
end $$;
/* Anyone who can edit posts for a brand can stop it there. Without a brand, every one they can reach stops. */
create function public.stop_autopilot(p_tenant uuid, p_brand uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_posts int := 0;
begin
  if p_brand is not null then perform app.require_brand(p_tenant, 'social.edit', p_brand); else perform app.require(p_tenant, 'social.edit'); end if;
  for r in select id, brand_id from public.autopilots where tenant_id = p_tenant and is_on and (p_brand is null or brand_id = p_brand) order by id loop
    continue when not app.can(p_tenant, 'social.edit', r.brand_id); v_posts := v_posts + app.halt_autopilot(r.id, 'person'); n := n + 1;
  end loop;
  return jsonb_build_object('stopped', n, 'returned', v_posts);
end $$;

create function app.tell_autopilot(a public.autopilots, p_event text, p_dedupe text, p_data jsonb, p_template text) returns void language sql security definer set search_path = '' as $$
  select app.notify(a.tenant_id, m.user_id, 'automation', p_event, p_dedupe || ':' || m.user_id, p_data || jsonb_build_object('brand', (select name from public.brands where id = a.brand_id)), p_template, null)
  from public.tenant_memberships m where m.tenant_id = a.tenant_id and m.status = 'active' and (m.user_id = a.turned_on_by or (p_event = 'autopilot_stopped' and m.is_owner))
$$;
/* A post it may not approve by itself, and why. Null means it may. */
create function app.autopilot_doubt(a public.autopilots, p public.social_posts, v public.social_post_versions) returns text language sql stable set search_path = '' as $$
  select case
    when not p.channels <@ a.channels then 'channel'
    when coalesce(trim(p.brief ->> 'offer'), '') <> '' then 'offer' -- a promise about money is a person's to make
    when exists (select 1 from jsonb_each_text(v.captions) c, unnest(a.blocked_words) w where position(w in lower(c.value)) > 0) then 'words' end
$$;
/* One company's turn. The caller has already taken on the person who switched it on. */
create function app.fly(a public.autopilots) returns int language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Kolkata')::date; v_from date; v uuid; pl public.post_plans; i public.post_plan_items; r record; p public.social_posts; ver public.social_post_versions; v_why text; v_photo uuid; n int := 0; v_made int;
begin
  -- A week at a time, two days ahead, so people can look first.
  v_from := greatest(v_today + 2, coalesce(a.planned_to, v_today) + 1);
  if v_from <= v_today + 3 then
    begin
      v := public.request_post_plan(a.tenant_id, a.brand_id, a.about, v_from, v_from + 6, a.weekdays, a.at_time, a.channels, a.language, a.details, gen_random_uuid()::text);
      update public.post_plans set autopilot_id = a.id where id = v;
      update public.autopilots set planned_to = v_from + 6 where id = a.id; n := n + 1;
    exception when raise_exception then if sqlerrm !~ '^TOO_MANY_JOBS' then raise; end if; -- the queue is full: next time
    end;
  end if;
  for pl in select * from public.post_plans where autopilot_id = a.id and status in ('ready','failed') and created_at > now() - interval '21 days' order by created_at for update loop
    if pl.status = 'failed' then perform app.tell_autopilot(a, 'autopilot_held', 'autopilot-plan:' || pl.id, jsonb_build_object('why', 'plan', 'plan', pl.id), null); continue; end if;
    v_made := 0;
    for i in select * from public.post_plan_items where plan_id = pl.id and status = 'proposed' order by at for update loop
      if i.at < now() + interval '1 hour' then update public.post_plan_items set status = 'skipped', decided_at = now() where id = i.id; continue; end if;
      if length(i.message) < 5 then perform app.tell_autopilot(a, 'autopilot_held', 'autopilot-plan:' || pl.id, jsonb_build_object('why', 'ideas', 'plan', pl.id), null); continue; end if;
      exit when (select count(*) from public.ai_jobs where tenant_id = a.tenant_id and status in ('queued','running')) >= 5;
      begin
        v := app.make_planned_post(pl, i, v_made * 3);
        if a.use_photos then
          -- The photo used longest ago, and only ones the company says it may use.
          select b.id into v_photo from public.brand_assets b where b.tenant_id = a.tenant_id and b.brand_id = a.brand_id and b.kind = 'photo' and b.status = 'ready' and b.rights <> 'unknown' and (b.rights_until is null or b.rights_until >= (i.at at time zone 'Asia/Kolkata')::date)
            order by exists (select 1 from public.ai_jobs j where j.tenant_id = a.tenant_id and j.kind = 'post.write' and j.status in ('queued','running') and j.input ->> 'asset' = b.id::text), (select max(x.created_at) from public.social_post_versions x where x.asset_id = b.id) nulls first, b.created_at, b.id limit 1;
          if v_photo is not null then update public.ai_jobs set input = jsonb_set(input, '{asset}', to_jsonb(v_photo)) where entity_id = v and kind = 'post.write'; end if;
        end if;
        update public.social_posts set autopilot_id = a.id, autopilot = 'working' where id = v;
        update public.post_plan_items set status = 'done', post_id = v, error = null, decided_by = a.turned_on_by, decided_at = now() where id = i.id; v_made := v_made + 1;
      exception when raise_exception or insufficient_privilege then
        if sqlerrm !~ '^[A-Z_]+(:[a-z_.:]*)?$' then raise; end if;
        update public.post_plan_items set error = sqlerrm where id = i.id; perform app.tell_autopilot(a, 'autopilot_held', 'autopilot-plan:' || pl.id, jsonb_build_object('why', 'limit', 'plan', pl.id), null);
      end;
    end loop;
    if not exists (select 1 from public.post_plan_items where plan_id = pl.id and status = 'proposed') then
      update public.post_plans set version = version + 1, status = 'done' where id = pl.id;
      perform app.tell_autopilot(a, 'autopilot_planned', 'autopilot-planned:' || pl.id, jsonb_build_object('plan', pl.id, 'posts', (select count(*) from public.post_plan_items where plan_id = pl.id and status = 'done'), 'approves', a.approves), null);
    elsif v_made > 0 then update public.post_plans set version = version + 1 where id = pl.id; end if;
    n := n + v_made;
  end loop;
  for r in select id from public.social_posts where autopilot_id = a.id and autopilot = 'working' and status <> 'generating' order by id limit 50 loop
    select * into p from public.social_posts where id = r.id for update; continue when p.autopilot <> 'working' or p.status = 'generating'; n := n + 1;
    select * into ver from public.social_post_versions where id = p.current_version_id;
    -- Once a person has touched it, it is theirs.
    if p.status not in ('draft','failed') or ver.created_by is not null or p.scheduled_at is distinct from (select at from public.post_plan_items where post_id = p.id) then
      update public.social_posts set autopilot = 'left' where id = p.id; continue; end if;
    v_why := case when p.status = 'failed' or ver.id is null then 'writing' when p.scheduled_at < now() then 'late' else app.autopilot_doubt(a, p, ver) end;
    begin
      if v_why in ('writing','late') then raise exception 'AUTOPILOT_HELD'; end if;
      perform set_config('app.autopilot', case when a.approves and v_why is null then 'auto' else 'ask' end, true);
      v := public.submit_post(p.id, p.current_version_id, '');
      if a.approves and v_why is null then
        perform public.decide_approval(v, true, ''); update public.approvals set decided_by_autopilot = true where id = v;
      end if;
      update public.social_posts set autopilot = case when v_why is not null then 'held' when a.approves then 'approved' else 'asked' end, autopilot_why = v_why where id = p.id;
    exception when raise_exception then
      if sqlerrm !~ '^(AUTOPILOT_HELD|MEDIA_REQUIRED|CAPTION_REQUIRED|CAPTION_TOO_LONG)' then raise; end if;
      v_why := case split_part(sqlerrm, ':', 1) when 'MEDIA_REQUIRED' then 'picture' when 'CAPTION_REQUIRED' then 'words_missing' when 'CAPTION_TOO_LONG' then 'long' else v_why end;
      update public.social_posts set autopilot = 'held', autopilot_why = v_why where id = p.id;
      perform app.tell_autopilot(a, 'autopilot_held', 'autopilot-post:' || p.id, jsonb_build_object('why', v_why, 'post', p.id, 'title', p.title), null);
    end;
    perform set_config('app.autopilot', 'ask', true);
  end loop;
  return n;
end $$;
create function public.run_autopilots() returns int language plpgsql security definer set search_path = '' as $$
declare r record; a public.autopilots; n int := 0; v_why text; v_claims text := current_setting('request.jwt.claims', true); v_sub text := current_setting('request.jwt.claim.sub', true);
begin
  for r in select id from public.autopilots where is_on order by checked_at nulls first, id limit 200 loop
    select * into a from public.autopilots where id = r.id and is_on for update skip locked; continue when not found;
    update public.autopilots set checked_at = now() where id = a.id;
    -- Every rule below is checked against the person who switched it on, as if they did it now.
    perform set_config('request.jwt.claim.sub', coalesce(a.turned_on_by::text, ''), true), set_config('request.jwt.claims', case when a.turned_on_by is null then '' else jsonb_build_object('sub', a.turned_on_by, 'role', 'authenticated', 'aal', 'aal2')::text end, true), set_config('app.autopilot', 'ask', true);
    begin
      v_why := case when not app.feature_access(a.tenant_id, 'controlled_autopilot') then 'plan'
        when a.turned_on_by is null or not app.can(a.tenant_id, 'social.edit', a.brand_id) or not app.can(a.tenant_id, 'approvals.decide', a.brand_id) then 'permission'
        when not exists (select 1 from public.brands where id = a.brand_id and status = 'active') then 'brand' end;
      if v_why is null then n := n + app.fly(a);
      else perform app.halt_autopilot(a.id, v_why); perform app.tell_autopilot(a, 'autopilot_stopped', 'autopilot-stopped:' || a.id || ':' || extract(epoch from now())::bigint, jsonb_build_object('why', v_why), 'autopilot_stopped'); n := n + 1; end if;
    exception when others then raise warning 'Autopilot % failed: %', a.id, sqlerrm; -- one company's trouble doesn't stop the rest
    end;
  end loop;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true), set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true), set_config('app.autopilot', '', true);
  return n;
end $$;

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
-- The log says it was the autopilot, and on whose authority.
select pg_temp.swap('app.audit(uuid,text,text,text,jsonb,text,uuid)', array[['coalesce(p_actor_type, case when', 'coalesce(p_actor_type, case when coalesce(current_setting(''app.autopilot'', true), '''') <> '''' then ''automation'' when']]);
-- Sent by nobody, so that whoever switched it on is asked as well.
select pg_temp.swap('public.submit_post(uuid,uuid,text)', array[['title, note, requested_by)', 'title, note, sent_by_autopilot, requested_by)'],
  ['coalesce(trim(p_note), ''''), auth.uid())', 'coalesce(trim(p_note), ''''), coalesce(current_setting(''app.autopilot'', true), '''') <> '''', case when coalesce(current_setting(''app.autopilot'', true), '''') = '''' then auth.uid() end)']]);
-- Nobody is asked about what it approves itself.
select pg_temp.swap('app.notify_approval()', array[['  if tg_op = ''INSERT'' then', '  if current_setting(''app.autopilot'', true) = ''auto'' then return null; end if;' || chr(10) || '  if tg_op = ''INSERT'' then']]);
drop function pg_temp.swap(text, text[]);

alter table public.autopilots enable row level security;
revoke all on public.autopilots from anon, authenticated;
grant all on public.autopilots to service_role;
grant select on public.autopilots to authenticated;
create policy autopilots_read on public.autopilots for select to authenticated using (app.can(tenant_id, 'social.view', brand_id) or app.has_support_access(tenant_id));
revoke execute on function public.save_autopilot(uuid, uuid, text, int[], time, text[], text, jsonb, boolean, boolean, text[], boolean), public.stop_autopilot(uuid, uuid), public.run_autopilots(), app.halt_autopilot(uuid, text),
  app.tell_autopilot(public.autopilots, text, text, jsonb, text), app.autopilot_doubt(public.autopilots, public.social_posts, public.social_post_versions), app.fly(public.autopilots) from public, anon, authenticated;
grant execute on function public.run_autopilots() to service_role;
grant execute on function public.save_autopilot(uuid, uuid, text, int[], time, text[], text, jsonb, boolean, boolean, text[], boolean), public.stop_autopilot(uuid, uuid) to authenticated, service_role;

update public.features set release_status = 'beta', description = 'Plans, writes and approves social posts inside limits you set.' where key = 'controlled_autopilot';
insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('autopilot', 'guides', 'Let autopilot look after your posts', 'It plans and writes posts every week, inside limits you set.', 31, 'Open Social Media, then Autopilot. Choose a brand, say what to talk about, and pick the days, the time and the channels.

**Who approves?**

- Every post waits for a person. This is how it starts.
- Or autopilot approves by itself. Posts with an offer, or with a word on your list, still wait for a person.

**What to expect**

- It plans a week at a time, at least two days ahead, so there is time to look.
- If someone edits a post or moves it, autopilot leaves that post to them.
- Instagram needs a picture. Let autopilot use your photos, and mark in Media which ones you have the right to use.
- Approved posts go out by themselves only where you have switched on automatic posting. You post the others yourself.
- It never touches ads, emails, videos or messages to customers.

**Stopping it**

Press Stop autopilot. It stops at once, and approved posts that haven''t gone out return to draft. It also stops when the person who switched it on loses the right to approve posts.', true)
on conflict (slug) do nothing;
