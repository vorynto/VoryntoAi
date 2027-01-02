-- Two versions of a landing page side by side. Half the visitors see each one, and the page counts which brings more enquiries.
create table public.landing_page_tests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  page_id uuid not null,
  version_a uuid,                         -- the page as it was live
  version_b uuid,                         -- the changed one
  draft_b int not null,                   -- which draft B was made from
  views_a int not null default 0, clicks_a int not null default 0, enquiries_a int not null default 0,
  views_b int not null default 0, clicks_b int not null default 0, enquiries_b int not null default 0,
  status text not null default 'running' check (status in ('running','ended')),
  winner text check (winner in ('a','b')), -- what people chose to keep
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  foreign key (tenant_id, page_id) references public.landing_pages (tenant_id, id) on delete cascade,
  foreign key (version_a) references public.landing_page_versions (id) on delete set null,
  foreign key (version_b) references public.landing_page_versions (id) on delete set null
);
create unique index landing_page_tests_one_idx on public.landing_page_tests (page_id) where status = 'running';
create index landing_page_tests_page_idx on public.landing_page_tests (page_id, started_at desc);
create index landing_page_tests_tenant_idx on public.landing_page_tests (tenant_id);
create index landing_page_tests_a_idx on public.landing_page_tests (version_a);
create index landing_page_tests_b_idx on public.landing_page_tests (version_b);
create trigger landing_page_tests_lock_tenant before update on public.landing_page_tests for each row execute function app.lock_tenant_id();

create function app.running_page_test(p_page uuid) returns public.landing_page_tests language sql stable security definer set search_path = '' as $$
  select * from public.landing_page_tests where page_id = p_page and status = 'running' $$;

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
select pg_temp.swap('public.publish_landing_page(uuid,integer,boolean)', array[
  ['  if p.version is distinct from p_version then raise exception ''EDIT_CONFLICT''; end if;', '  if p.version is distinct from p_version then raise exception ''EDIT_CONFLICT''; end if;
  if (app.running_page_test(p.id)).id is not null then raise exception ''PAGE_TEST_RUNNING''; end if;']]);
select pg_temp.swap('public.unpublish_landing_page(uuid)', array[
  ['  update public.landing_pages set published_version_id = null', '  update public.landing_page_tests set status = ''ended'', winner = ''a'', ended_at = now() where page_id = p.id and status = ''running'';
  update public.landing_pages set published_version_id = null']]);
-- The page a visitor gets, and the other version while a test runs. The website picks one and keeps to it for that visitor.
select pg_temp.swap('public.get_landing_page(text)', array[
  ['v jsonb; f public.lead_forms;', 'v jsonb; f public.lead_forms; pt public.landing_page_tests; vb jsonb; fb public.lead_forms;'],
  ['  return jsonb_build_object(''live'', true,', '  pt := app.running_page_test(p.id);
  if pt.id is not null then
    select content into vb from public.landing_page_versions where id = pt.version_b;
    select y.* into fb from jsonb_array_elements(vb -> ''sections'') s join public.lead_forms y on y.id = (s ->> ''form'')::uuid;
  end if;
  return jsonb_build_object(''test'', case when vb is not null then jsonb_build_object(''id'', pt.id, ''content'', vb, ''form'', case when fb.id is not null then public.get_lead_form(fb.token) || jsonb_build_object(''token'', fb.token) end) end, ''live'', true,']]);
select pg_temp.swap('public.landing_page_asset(text,uuid)', array[['on v.id = p.published_version_id', 'on v.id in (p.published_version_id, (app.running_page_test(p.id)).version_b)'], ['select a.storage_path', 'select distinct a.storage_path']]);
drop function pg_temp.swap(text, text[]);

create function app.count_page_test(p_page uuid, p_variant text, p_views int, p_clicks int, p_enquiries int) returns void language sql security definer set search_path = '' as $$
  update public.landing_page_tests set
    views_a = views_a + case when p_variant = 'a' then p_views else 0 end, clicks_a = clicks_a + case when p_variant = 'a' then p_clicks else 0 end, enquiries_a = enquiries_a + case when p_variant = 'a' then p_enquiries else 0 end,
    views_b = views_b + case when p_variant = 'b' then p_views else 0 end, clicks_b = clicks_b + case when p_variant = 'b' then p_clicks else 0 end, enquiries_b = enquiries_b + case when p_variant = 'b' then p_enquiries else 0 end
  where page_id = p_page and status = 'running' and p_variant in ('a','b')
$$;
drop function public.count_landing_event(text, text);
create function public.count_landing_event(p_slug text, p_kind text, p_variant text default null) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.live_page(p_slug);
begin
  if p.id is not null and p_kind in ('view','click') then
    perform app.count_page(p, (p_kind = 'view')::int, (p_kind = 'click')::int, 0);
    perform app.count_page_test(p.id, p_variant, (p_kind = 'view')::int, (p_kind = 'click')::int, 0);
  end if;
end $$;
drop function public.submit_landing_page(text, text, jsonb, text, text, jsonb);
create function public.submit_landing_page(p_slug text, p_token text, p_lead jsonb, p_message text, p_consent text, p_utm jsonb, p_variant text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.live_page(p_slug); v_ok boolean;
begin
  if p.id is null or not exists (select 1 from public.landing_page_versions v, jsonb_array_elements(v.content -> 'sections') s join public.lead_forms f on f.id = (s ->> 'form')::uuid
    where v.id in (p.published_version_id, (app.running_page_test(p.id)).version_b) and f.token = p_token) then return false; end if;
  v_ok := public.submit_lead_form(p_token, p_lead, p_message, p_consent, case when coalesce(p_utm ->> 'utm_campaign', '') = '' then coalesce(p_utm, '{}') || jsonb_build_object('utm_campaign', p.name) else p_utm end);
  if v_ok then perform app.count_page(p, 0, 0, 1); perform app.count_page_test(p.id, p_variant, 0, 0, 1); end if;
  return v_ok;
end $$;

/* Shows the draft to half the visitors. It goes through the same checks as publishing, and the live page stays as it is. */
create function public.start_page_test(p_page uuid, p_version int, p_testimonials_real boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page); v_b uuid; v_id uuid;
begin
  if p.published_version_id is null then raise exception 'PAGE_NOT_LIVE'; end if;
  if p.published_draft is not distinct from p.version then raise exception 'PAGE_TEST_SAME'; end if;
  perform public.publish_landing_page(p_page, p_version, p_testimonials_real);
  select published_version_id into v_b from public.landing_pages where id = p.id;
  update public.landing_pages set published_version_id = p.published_version_id, published_draft = p.published_draft, published_at = p.published_at where id = p.id;
  if not exists (select 1 from public.landing_page_versions where id = p.published_version_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.landing_page_tests (tenant_id, page_id, version_a, version_b, draft_b, started_by) values (p.tenant_id, p.id, p.published_version_id, v_b, p.version, auth.uid()) returning id into v_id;
  perform app.audit(p.tenant_id, 'landing_page.test_started', 'landing_page', p.id::text, jsonb_build_object('name', p.name));
  return v_id;
end $$;
/* Ends the test and shows everyone the version people chose. */
create function public.end_page_test(p_test uuid, p_keep text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.landing_page_tests; p public.landing_pages; v_page uuid;
begin
  select page_id into v_page from public.landing_page_tests where id = p_test;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  p := app.open_page(v_page);
  select * into t from public.landing_page_tests where id = p_test for update;
  if p_keep is null or p_keep not in ('a','b') then raise exception 'INVALID_PAGE'; end if;
  if t.status <> 'running' then return; end if;
  update public.landing_page_tests set status = 'ended', winner = p_keep, ended_at = now() where id = t.id;
  if p_keep = 'b' then update public.landing_pages set published_version_id = t.version_b, published_draft = t.draft_b, published_at = now() where id = p.id; end if;
  perform app.audit(p.tenant_id, 'landing_page.test_ended', 'landing_page', p.id::text, jsonb_build_object('name', p.name, 'kept', p_keep));
end $$;

alter table public.landing_page_tests enable row level security;
revoke all on public.landing_page_tests from anon, authenticated;
grant all on public.landing_page_tests to service_role;
grant select on public.landing_page_tests to authenticated;
create policy landing_page_tests_read on public.landing_page_tests for select to authenticated using (exists (select 1 from public.landing_pages p where p.id = page_id));
revoke all on function app.running_page_test(uuid), app.count_page_test(uuid, text, int, int, int), public.count_landing_event(text, text, text), public.submit_landing_page(text, text, jsonb, text, text, jsonb, text),
  public.start_page_test(uuid, int, boolean), public.end_page_test(uuid, text) from public, anon, authenticated;
grant execute on function public.count_landing_event(text, text, text), public.submit_landing_page(text, text, jsonb, text, text, jsonb, text) to service_role;
grant execute on function public.start_page_test(uuid, int, boolean), public.end_page_test(uuid, text) to authenticated;

insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values
('test-two-landing-pages', 'guides', 'Test two versions of a landing page', 'Show a change to half your visitors and see which version brings more enquiries.', 'A different heading or offer can bring more enquiries. A test shows you, instead of guessing.

1. Publish the page.
2. Change something, such as the main heading, and save the draft. Don’t publish it.
3. Under Test two versions, press Start the test.

Half your visitors now see the page as it was, and half see your change. Each visitor keeps seeing the same one.

## When to stop

Change one thing at a time and let the test run for at least a week. The page tells you when one version is clearly ahead. Until then, a small lead can be luck.

## Ending it

Choose the version to keep. Everyone sees it from then on. Taking the page offline also ends the test and keeps the page as it was.', true, 61),
('reports-by-email', 'guides', 'Get your report by email', 'Send the main figures to your team every week or month.', 'Open Analytics, then Reports by email. Choose the day, the time and who gets it.

A weekly report covers Monday to Sunday of the week before. A monthly one covers the month before. Both compare the figures with the time before that.

Only people in your workspace who can open Analytics can get one, and each person sees only the brands they work on. If someone leaves your workspace, their reports stop.', true, 62)
on conflict (slug) do nothing;
