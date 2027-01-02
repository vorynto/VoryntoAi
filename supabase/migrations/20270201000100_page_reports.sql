-- Visitors can report a landing page, and our staff can take it down. Also keeps a short list of errors on the website.
insert into public.platform_role_permissions (role, permission) values ('platform_admin','pages.review'), ('support_executive','pages.review') on conflict do nothing;

alter table public.landing_pages add column blocked_at timestamptz, add column blocked_note text check (length(blocked_note) <= 1000);
-- Written to our staff. The company never sees who reported it, or that it was reported, unless we take the page down.
create table public.page_reports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  page_id uuid not null,
  version_id uuid, -- what was live when it was reported
  reason text not null check (reason in ('scam','pretends','harmful','private','copyright','other')),
  details text not null check (length(details) between 10 and 2000),
  email text check (length(email) <= 254),
  status text not null default 'open' check (status in ('open','kept','taken_down')),
  note text check (length(note) <= 1000),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, page_id) references public.landing_pages (tenant_id, id) on delete cascade
);
create index page_reports_open_idx on public.page_reports (created_at) where status = 'open';
create index page_reports_page_idx on public.page_reports (tenant_id, page_id);
create index page_reports_decider_idx on public.page_reports (decided_by);
create trigger page_reports_lock_tenant before update on public.page_reports for each row execute function app.lock_tenant_id();
alter table public.page_reports enable row level security;
revoke all on public.page_reports from anon, authenticated;
grant all on public.page_reports to service_role;
grant select on public.page_reports to authenticated;
create policy page_reports_read on public.page_reports for select to authenticated using ((select app.platform_can('pages.review')));

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
-- Everything public goes through live_page: the page, its pictures, its counts and its form.
select pg_temp.swap('app.live_page(text)', array[['p.published_version_id is not null', 'p.published_version_id is not null and p.blocked_at is null']]);
select pg_temp.swap('public.publish_landing_page(uuid,integer,boolean)', array[
  ['if p.version is distinct from p_version then', 'if p.blocked_at is not null then raise exception ''PAGE_TAKEN_DOWN''; end if;
  if p.version is distinct from p_version then']]);
-- Deleting a page would also delete the reports about it, and it could come back under the same address.
select pg_temp.swap('public.delete_landing_page(uuid)', array[['begin', 'begin
  if p.blocked_at is not null then raise exception ''PAGE_TAKEN_DOWN''; end if;']]);
drop function pg_temp.swap(text, text[]);

/* True when the report was taken, or when enough about this page is waiting already. */
create function public.report_landing_page(p_slug text, p_reason text, p_details text, p_email text) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.live_page(p_slug); v text := trim(coalesce(p_details, ''));
begin
  if p.id is null then return false; end if;
  if length(v) < 10 then raise exception 'REPORT_DETAILS'; end if;
  perform pg_advisory_xact_lock(hashtextextended('page-report:' || p.id, 0));
  if (select count(*) from public.page_reports where page_id = p.id and status = 'open') >= 50 then return true; end if;
  insert into public.page_reports (tenant_id, page_id, version_id, reason, details, email) values (p.tenant_id, p.id, p.published_version_id, p_reason, left(v, 2000), nullif(lower(trim(coalesce(p_email, ''))), ''));
  perform app.enqueue_email('page-report:' || p.id || ':' || (now() at time zone 'Asia/Kolkata')::date || ':' || u.id, u.email, 'page_reported', jsonb_build_object('title', p.name, 'address', p.slug))
    from public.platform_staff s join public.profiles u on u.id = s.user_id
    where s.role = 'super_admin' or exists (select 1 from public.platform_role_permissions r where r.role = s.role and r.permission = 'pages.review');
  return true;
end $$;
create function public.page_report_queue() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('pages.review');
  return coalesce((select jsonb_agg(x order by open desc, last desc) from (
    select count(*) filter (where r.status = 'open') > 0 open, max(r.created_at) last, jsonb_build_object('page', p.id, 'name', p.name, 'address', p.slug, 'company', t.name, 'tenant', t.id, 'live', p.published_version_id is not null and p.blocked_at is null,
      'taken_down', p.blocked_at, 'note', p.blocked_note, 'open', count(*) filter (where r.status = 'open'), 'reports', (select jsonb_agg(to_jsonb(y) order by y.created_at desc) from (select id, reason, details, email, status, note, created_at, decided_at from public.page_reports z where z.page_id = p.id order by created_at desc limit 20) y)) x
    from public.page_reports r join public.landing_pages p on p.id = r.page_id join public.tenants t on t.id = p.tenant_id group by p.id, t.id order by 1 desc, 2 desc limit 100) q), '[]');
end $$;
/* p_do: 'keep' closes the reports, 'take_down' also stops the page, 'allow' lets the company publish it again. */
create function public.review_landing_page(p_page uuid, p_do text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages; v text := trim(coalesce(p_note, ''));
begin
  perform app.require_platform('pages.review');
  select * into p from public.landing_pages where id = p_page for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_do not in ('keep','take_down','allow') then raise exception 'INVALID_INPUT'; end if;
  if length(v) < 10 then raise exception 'REASON_REQUIRED'; end if;
  if p_do = 'allow' then
    if p.blocked_at is null then return; end if;
    update public.landing_pages set blocked_at = null, blocked_note = null where id = p.id;
    perform app.email_owners(p.tenant_id, 'page-allowed:' || p.id || ':' || extract(epoch from now())::bigint, 'page_allowed', jsonb_build_object('title', p.name, 'page', p.id));
  else
    update public.page_reports set status = case p_do when 'keep' then 'kept' else 'taken_down' end, note = left(v, 1000), decided_by = auth.uid(), decided_at = now() where page_id = p.id and status = 'open';
    if p_do = 'take_down' and p.blocked_at is null then
      update public.landing_pages set blocked_at = now(), blocked_note = left(v, 1000) where id = p.id;
      perform app.email_owners(p.tenant_id, 'page-blocked:' || p.id || ':' || extract(epoch from now())::bigint, 'page_taken_down', jsonb_build_object('title', p.name, 'page', p.id, 'note', left(v, 1000)));
    end if;
  end if;
  perform app.audit(p.tenant_id, 'landing_page.' || case p_do when 'keep' then 'reports_closed' when 'allow' then 'allowed_again' else 'taken_down' end, 'landing_page', p.id::text, jsonb_build_object('note', left(v, 1000)), 'platform_staff');
end $$;

-- ---------------------------------------------------------------- errors on the website
-- One row for each different error, without who met it. Email addresses, links, long numbers and ids are taken out before it is kept.
create table app.site_errors (
  fingerprint text primary key,
  place text not null check (place in ('server','browser')),
  path text not null, message text not null, digest text, release text,
  times bigint not null default 1,
  first_at timestamptz not null default now(), last_at timestamptz not null default now(),
  fixed_at timestamptz
);
revoke all on app.site_errors from public, anon, authenticated;
create function public.record_site_error(p_place text, p_path text, p_message text, p_digest text, p_release text) returns void language plpgsql security definer set search_path = '' as $$
declare m text := left(coalesce(nullif(trim(p_message), ''), 'Unknown error'), 2000); v_path text := left(coalesce(p_path, ''), 200); f text;
begin
  m := regexp_replace(m, '[^\s@<>"'']+@[^\s@<>"'']+', '[email]', 'g');
  m := regexp_replace(m, '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', '[id]', 'g');
  m := regexp_replace(m, 'https?://\S+', '[address]', 'g');
  m := regexp_replace(m, '[A-Za-z0-9_-]{24,}', '[code]', 'g');
  m := left(regexp_replace(m, '\+?\d[\d -]{5,}\d', '[number]', 'g'), 300);
  f := md5(p_place || '|' || v_path || '|' || m);
  delete from app.site_errors where last_at < now() - interval '30 days';
  if not exists (select 1 from app.site_errors where fingerprint = f) and (select count(*) from app.site_errors) >= 500 then return; end if;
  insert into app.site_errors as e (fingerprint, place, path, message, digest, release) values (f, p_place, v_path, m, left(p_digest, 40), left(p_release, 40))
    on conflict (fingerprint) do update set times = e.times + 1, last_at = now(), digest = excluded.digest, release = excluded.release, fixed_at = null;
end $$;
create function public.admin_site_errors() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('system.view');
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.last_at desc) from (select * from app.site_errors where fixed_at is null order by last_at desc limit 50) x), '[]');
end $$;
create function public.admin_fix_site_error(p_fingerprint text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('system.view');
  update app.site_errors set fixed_at = now() where fingerprint = p_fingerprint;
end $$;

revoke all on function public.report_landing_page(text, text, text, text), public.page_report_queue(), public.review_landing_page(uuid, text, text), public.record_site_error(text, text, text, text, text), public.admin_site_errors(), public.admin_fix_site_error(text) from public, anon, authenticated;
grant execute on function public.report_landing_page(text, text, text, text), public.record_site_error(text, text, text, text, text) to service_role;
grant execute on function public.page_report_queue(), public.review_landing_page(uuid, text, text), public.admin_site_errors(), public.admin_fix_site_error(text) to authenticated;
