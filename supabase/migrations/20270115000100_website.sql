-- The public website, run from Super Admin: blog posts, extra pages, the wording of the built-in pages, pictures and redirects.
-- Every save is a new version. Visitors see the version that was published, never a later draft.

insert into public.platform_role_permissions (role, permission) values ('platform_admin','website.edit'), ('platform_admin','website.publish'), ('content_admin','website.edit'), ('content_admin','website.publish');

create table public.site_docs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('post','page','words')), -- words: what a built-in page says, by its key
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 80),
  title text not null default '',        -- of the latest save
  version int not null default 1,        -- the latest save
  live_version int,                      -- what visitors see. Null: nothing, or the original words
  archived boolean not null default false,
  published_at timestamptz,              -- the first time
  live_at timestamptz,                   -- the last time
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, slug),
  check (not archived or live_version is null)
);
create trigger site_docs_touch before update on public.site_docs for each row execute function app.touch_updated_at();
create table public.site_doc_versions (
  doc_id uuid not null references public.site_docs (id) on delete cascade,
  version int not null,
  content jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) <= 80000),
  saved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (doc_id, version)
);
create table public.site_files (
  id uuid primary key,
  name text not null check (length(name) between 1 and 160),
  bytes int not null check (bytes between 1 and 10485760),
  width int not null check (width between 1 and 6000),
  height int not null check (height between 1 and 6000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.site_redirects (
  from_path text primary key check (from_path ~ '^(/[A-Za-z0-9._~%-]+)+$' and length(from_path) <= 300),
  to_path text not null check ((to_path ~ '^/([^/\\[:space:]][^\\[:space:]]*)?$' or to_path ~ '^https://[^\\[:space:]]+$') and length(to_path) <= 500),
  created_at timestamptz not null default now()
);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('website-files', 'website-files', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function app.site_path(p_kind text, p_slug text) returns text language sql immutable set search_path = '' as $$ select case p_kind when 'post' then '/blog/' || p_slug when 'page' then '/' || p_slug end $$;
create function app.open_site_doc(p_doc uuid, p_version int, p_permission text) returns public.site_docs language plpgsql security definer set search_path = '' as $$
declare d public.site_docs;
begin
  perform app.require_platform(p_permission);
  select * into d from public.site_docs where id = p_doc for update; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if d.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  return d;
end $$;
create function app.log_site(d public.site_docs, p_action text) returns void language sql security definer set search_path = '' as $$
  select app.audit(null, 'website.' || p_action, 'site_doc', d.id::text, jsonb_build_object('kind', d.kind, 'address', d.slug, 'version', d.version), 'platform_staff')
$$;

/* Saves a draft. What visitors see doesn't change, except that a live page's new address works at once and the old one leads to it. */
create function public.admin_save_site_doc(p_doc uuid, p_version int, p_kind text, p_slug text, p_content jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare d public.site_docs; v_slug text := lower(trim(coalesce(p_slug, ''))); v jsonb;
begin
  perform app.require_platform('website.edit');
  if p_content is null or jsonb_typeof(p_content) <> 'object' or length(p_content::text) > 80000 or exists (select 1 from jsonb_each(p_content) x where jsonb_typeof(x.value) <> 'string') then raise exception 'INVALID_SITE_TEXT'; end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v_slug) not between 2 and 80 then raise exception 'INVALID_SITE_ADDRESS'; end if;
  if p_kind = 'page' and v_slug = any (array['about','account','admin','agents','api','app','auth','blog','checkout','contact','demo','f','faq','features','files','forgot-password','help','images','industries','invite','legal','login','p','pricing','reset-password','services','signup','status','verify-email']) then raise exception 'SITE_ADDRESS_TAKEN'; end if;
  -- Empty boxes aren't kept, so an empty box always means the original words.
  select coalesce(jsonb_object_agg(x.key, trim(replace(x.value, E'\r', ''))), '{}') into v from jsonb_each_text(p_content) x where trim(x.value) <> '';
  if p_kind <> 'words' and coalesce(length(v ->> 'title'), 0) not between 1 and 160 then raise exception 'SITE_TITLE_REQUIRED'; end if;
  if v ? 'cover' and not exists (select 1 from public.site_files f where f.id::text = v ->> 'cover') then raise exception 'INVALID_SITE_TEXT'; end if;
  if p_doc is null then
    if exists (select 1 from public.site_docs where kind = p_kind and slug = v_slug) then raise exception 'SITE_ADDRESS_TAKEN'; end if;
    insert into public.site_docs (kind, slug, title, updated_by) values (p_kind, v_slug, coalesce(v ->> 'title', ''), auth.uid()) returning * into d;
  else
    d := app.open_site_doc(p_doc, p_version, 'website.edit');
    if d.kind is distinct from p_kind or (d.kind = 'words' and d.slug <> v_slug) then raise exception 'INVALID_SITE_TEXT'; end if;
    if d.slug <> v_slug then
      if exists (select 1 from public.site_docs where kind = d.kind and slug = v_slug) then raise exception 'SITE_ADDRESS_TAKEN'; end if;
      if d.live_version is not null then
        perform app.require_platform('website.publish');
        delete from public.site_redirects where from_path = app.site_path(d.kind, v_slug);
        insert into public.site_redirects (from_path, to_path) values (app.site_path(d.kind, d.slug), app.site_path(d.kind, v_slug)) on conflict (from_path) do update set to_path = excluded.to_path;
      end if;
      update public.site_docs set slug = v_slug where id = d.id;
    end if;
    if v = (select content from public.site_doc_versions where doc_id = d.id and version = d.version) then return d.id; end if;
    update public.site_docs set version = version + 1, title = coalesce(v ->> 'title', ''), updated_by = auth.uid() where id = d.id returning * into d;
  end if;
  insert into public.site_doc_versions (doc_id, version, content, saved_by) values (d.id, d.version, v, auth.uid());
  perform app.log_site(d, 'saved');
  return d.id;
end $$;
/* Puts exactly the version on the screen in front of visitors. */
create function public.admin_publish_site_doc(p_doc uuid, p_version int) returns void language plpgsql security definer set search_path = '' as $$
declare d public.site_docs := app.open_site_doc(p_doc, p_version, 'website.publish'); v jsonb;
begin
  select content into v from public.site_doc_versions where doc_id = d.id and version = d.version;
  if d.kind <> 'words' then
    if coalesce(v ->> 'body', '') = '' then raise exception 'SITE_BODY_REQUIRED'; end if;
    if v ? 'cover' and coalesce(v ->> 'cover_alt', '') = '' then raise exception 'SITE_ALT_REQUIRED'; end if;
    delete from public.site_redirects where from_path = app.site_path(d.kind, d.slug);
  end if;
  update public.site_docs set live_version = version, archived = false, published_at = coalesce(published_at, now()), live_at = now() where id = d.id;
  perform app.log_site(d, 'published');
end $$;
/* Takes it off the website. A built-in page goes back to its original words. */
create function public.admin_unpublish_site_doc(p_doc uuid, p_version int, p_archive boolean) returns void language plpgsql security definer set search_path = '' as $$
declare d public.site_docs := app.open_site_doc(p_doc, p_version, 'website.publish');
begin
  update public.site_docs set live_version = null, archived = coalesce(p_archive, false) and kind <> 'words' where id = d.id;
  perform app.log_site(d, case when p_archive then 'archived' else 'unpublished' end);
end $$;
/* An old version comes back as a new draft, so nothing in between is lost. */
create function public.admin_restore_site_doc(p_doc uuid, p_version int, p_from int) returns void language plpgsql security definer set search_path = '' as $$
declare d public.site_docs := app.open_site_doc(p_doc, p_version, 'website.edit'); v jsonb;
begin
  select content into v from public.site_doc_versions where doc_id = d.id and version = p_from; if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update public.site_docs set version = version + 1, title = coalesce(v ->> 'title', ''), updated_by = auth.uid() where id = d.id returning * into d;
  insert into public.site_doc_versions (doc_id, version, content, saved_by) values (d.id, d.version, v, auth.uid());
  perform app.log_site(d, 'restored');
end $$;
create function public.admin_add_site_file(p_id uuid, p_name text, p_bytes int, p_width int, p_height int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('website.edit');
  insert into public.site_files (id, name, bytes, width, height, created_by) values (p_id, coalesce(nullif(left(trim(p_name), 160), ''), 'picture'), p_bytes, p_width, p_height, auth.uid());
end $$;
create function public.admin_save_redirect(p_from text, p_to text) returns void language plpgsql security definer set search_path = '' as $$
declare v_from text := rtrim(trim(coalesce(p_from, '')), '/'); v_to text := trim(coalesce(p_to, '')); v_next text; n int := 0;
begin
  perform app.require_platform('website.publish');
  if v_from !~ '^(/[A-Za-z0-9._~%-]+)+$' or length(v_from) > 300 or length(v_to) > 500 or not (v_to ~ '^/([^/\\[:space:]][^\\[:space:]]*)?$' or v_to ~ '^https://[^\\[:space:]]+$') then raise exception 'INVALID_REDIRECT'; end if;
  v_next := v_to;
  while v_next is not null and n < 20 loop
    if v_next = v_from then raise exception 'REDIRECT_LOOP'; end if;
    select to_path into v_next from public.site_redirects where from_path = v_next; n := n + 1;
  end loop;
  insert into public.site_redirects (from_path, to_path) values (v_from, v_to) on conflict (from_path) do update set to_path = excluded.to_path;
  perform app.audit(null, 'website.redirect_saved', 'site_redirect', v_from, jsonb_build_object('to', v_to), 'platform_staff');
end $$;
create function public.admin_delete_redirect(p_from text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('website.publish');
  delete from public.site_redirects where from_path = p_from; if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.audit(null, 'website.redirect_deleted', 'site_redirect', p_from, '{}', 'platform_staff');
end $$;

/* Everything the website needs to know except the text of posts and pages. With p_draft, staff see the latest saves instead. */
create function public.get_site(p_draft boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p_draft, false) then perform app.require_platform('website.edit'); end if;
  return (with d as (select s.kind, s.slug, s.published_at, s.live_at, s.live_version, v.content c from public.site_docs s join public.site_doc_versions v on v.doc_id = s.id and v.version = case when p_draft then s.version else s.live_version end where not s.archived)
    select jsonb_build_object(
      'words', (select coalesce(jsonb_object_agg(slug, jsonb_build_object('version', live_version, 'text', c)), '{}') from d where kind = 'words'),
      'pages', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', c ->> 'title', 'menu', coalesce(c ->> 'menu', 'none'), 'updated_at', live_at) order by c ->> 'title'), '[]') from d where kind = 'page'),
      'posts', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', c ->> 'title', 'summary', coalesce(c ->> 'summary', ''), 'category', coalesce(c ->> 'category', ''), 'cover', c ->> 'cover', 'cover_alt', c ->> 'cover_alt', 'published_at', published_at, 'updated_at', live_at) order by published_at desc nulls first, slug), '[]') from d where kind = 'post'),
      'redirects', (select coalesce(jsonb_object_agg(from_path, to_path), '{}') from public.site_redirects)));
end $$;
create function public.get_site_doc(p_kind text, p_slug text, p_draft boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p_draft, false) then perform app.require_platform('website.edit'); end if;
  return (select jsonb_build_object('text', v.content, 'published_at', s.published_at, 'updated_at', s.live_at) from public.site_docs s join public.site_doc_versions v on v.doc_id = s.id and v.version = case when p_draft then s.version else s.live_version end
    where s.kind = p_kind and s.slug = p_slug and s.kind <> 'words' and not s.archived);
end $$;

do $$ declare t text; f record; begin
  foreach t in array array['site_docs','site_doc_versions','site_files','site_redirects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select app.platform_can(''website.edit'')))', t || '_read', t);
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('site_path','open_site_doc','log_site'))
       or (n.nspname = 'public' and p.proname in ('admin_save_site_doc','admin_publish_site_doc','admin_unpublish_site_doc','admin_restore_site_doc','admin_add_site_file','admin_save_redirect','admin_delete_redirect','get_site','get_site_doc')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.get_site(boolean), public.get_site_doc(text, text, boolean) to anon;
