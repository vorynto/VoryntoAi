-- Media library (videos, audio, PDFs, folders, tags, rights) and search across a workspace.

-- ---------------------------------------------------------------- folders
create table public.media_folders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, brand_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create unique index media_folders_name_idx on public.media_folders (brand_id, lower(name));
create trigger media_folders_lock_tenant before update on public.media_folders for each row execute function app.lock_tenant_id();

-- ---------------------------------------------------------------- files
-- Photos and logos stay as they were. Other files go from the browser straight to storage, so their row exists before the file does.
alter table public.brand_assets
  drop constraint brand_assets_kind_check, drop constraint brand_assets_mime_check, drop constraint brand_assets_bytes_check,
  alter column width drop not null, alter column height drop not null,
  add column status text not null default 'ready' check (status in ('uploading','ready')),
  add column folder_id uuid,
  add column about text not null default '' check (length(about) <= 1000),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 15),
  add column rights text not null default 'unknown' check (rights in ('own','permission','licensed','unknown')),
  add column rights_note text not null default '' check (length(rights_note) <= 300),
  add column rights_until date,
  add column hash text check (hash ~ '^[0-9a-f]{64}$'), -- of the stored file, to notice the same one twice
  add constraint brand_assets_file_check check (case
    when kind in ('logo','photo') then mime in ('image/png','image/jpeg','image/webp') and bytes between 1 and 10485760 and width is not null and height is not null
    when kind = 'video' then mime in ('video/mp4','video/webm','video/quicktime') and bytes between 1 and 52428800
    when kind = 'audio' then mime in ('audio/mpeg','audio/mp4','audio/wav') and bytes between 1 and 52428800
    when kind = 'document' then mime = 'application/pdf' and bytes between 1 and 52428800
    else false end),
  add foreign key (tenant_id, brand_id, folder_id) references public.media_folders (tenant_id, brand_id, id) on delete set null (folder_id);
create index brand_assets_folder_idx on public.brand_assets (folder_id) where folder_id is not null;
create index brand_assets_uploading_idx on public.brand_assets (created_at) where status = 'uploading';
create unique index brand_assets_same_idx on public.brand_assets (brand_id, hash) where hash is not null and kind <> 'logo';
grant insert (folder_id, rights, hash) on public.brand_assets to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-media', 'brand-media', false, 52428800, array['video/mp4','video/webm','video/quicktime','audio/mpeg','audio/mp4','audio/wav','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

/* Only the server can say that a file arrived. */
create function app.start_asset() returns trigger language plpgsql set search_path = '' as $$
begin new.status := case when new.kind in ('logo','photo') then 'ready' else 'uploading' end; return new; end $$;
create trigger brand_assets_start before insert on public.brand_assets for each row execute function app.start_asset();

/* Posters and landing pages show pictures. A video or PDF in their place would leave a hole. */
create function app.pictures_only() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.brand_assets where id = any (new.asset_ids) and kind not in ('logo','photo')) then raise exception 'ASSET_NOT_FOUND'; end if;
  return new;
end $$;
create trigger design_versions_pictures before insert on public.design_versions for each row execute function app.pictures_only();
create trigger landing_pages_pictures before insert or update of asset_ids on public.landing_pages for each row execute function app.pictures_only();

create function app.require_media(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app.can(p_tenant, 'creative.edit', p_brand) or app.can(p_tenant, 'brands.edit', p_brand) or app.can(p_tenant, 'landing_pages.manage', p_brand)) then perform app.require_brand(p_tenant, 'creative.edit', p_brand); end if;
end $$;
create function public.save_media_folder(p_tenant uuid, p_brand uuid, p_folder uuid, p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; v_name text := trim(coalesce(p_name, ''));
begin
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant) or not app.can_access_brand(p_tenant, p_brand) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_media(p_tenant, p_brand);
  if length(v_name) not between 1 and 60 then raise exception 'FOLDER_NAME_REQUIRED'; end if;
  if exists (select 1 from public.media_folders where brand_id = p_brand and lower(name) = lower(v_name) and id is distinct from p_folder) then raise exception 'FOLDER_EXISTS'; end if;
  if p_folder is null then
    if (select count(*) from public.media_folders where brand_id = p_brand) >= 100 then raise exception 'TOO_MANY_FOLDERS'; end if;
    insert into public.media_folders (tenant_id, brand_id, name, created_by) values (p_tenant, p_brand, v_name, auth.uid()) returning id into v;
  else
    update public.media_folders set name = v_name where id = p_folder and brand_id = p_brand and tenant_id = p_tenant returning id into v;
    if v is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  return v;
end $$;
/* The files stay in the library, outside any folder. */
create function public.delete_media_folder(p_folder uuid) returns void language plpgsql security definer set search_path = '' as $$
declare f public.media_folders;
begin
  select * into f from public.media_folders where id = p_folder for update;
  if not found or not app.can_access_brand(f.tenant_id, f.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_media(f.tenant_id, f.brand_id);
  delete from public.media_folders where id = f.id;
end $$;
create function public.save_asset(p_asset uuid, p_name text, p_about text, p_tags text[], p_folder uuid, p_rights text, p_rights_note text, p_rights_until date) returns void language plpgsql security definer set search_path = '' as $$
declare a public.brand_assets; v text[];
begin
  select * into a from public.brand_assets where id = p_asset for update;
  if not found or not app.can_access_brand(a.tenant_id, a.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_media(a.tenant_id, a.brand_id);
  if length(trim(coalesce(p_name, ''))) not between 1 and 160 then raise exception 'FILE_NAME_REQUIRED'; end if;
  if p_folder is not null and not exists (select 1 from public.media_folders where id = p_folder and brand_id = a.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select coalesce(array_agg(t order by n), '{}') into v from (select t, min(n) n from (select lower(trim(both ' #' from x)) t, n from unnest(coalesce(p_tags, '{}')) with ordinality u(x, n)) q where t <> '' group by t) d;
  if cardinality(v) > 15 or exists (select 1 from unnest(v) x where length(x) > 40) then raise exception 'INVALID_TAGS'; end if;
  update public.brand_assets set name = trim(p_name), about = trim(coalesce(p_about, '')), tags = v, folder_id = p_folder, rights = p_rights, rights_note = trim(coalesce(p_rights_note, '')), rights_until = p_rights_until where id = a.id;
end $$;
/* The server calls this after reading the stored file and finding what was promised. */
create function public.finish_asset(p_asset uuid, p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.brand_assets set status = 'ready', hash = p_hash where id = p_asset and status = 'uploading';
  return found;
exception when unique_violation then raise exception 'ASSET_EXISTS';
end $$;

-- ---------------------------------------------------------------- search
/* Runs with the reader's own access: row level security on every table decides what can be found. Every word must appear. */
create function public.search_workspace(p_tenant uuid, p_query text) returns table (kind text, id uuid, title text, detail text) language plpgsql stable security invoker set search_path = '' as $$
declare v text := lower(trim(regexp_replace(left(coalesce(p_query, ''), 80), '\s+', ' ', 'g'))); w text[]; v_digits text := regexp_replace(left(coalesce(p_query, ''), 80), '\D', '', 'g'); v_phone text;
begin
  if length(v) < 2 then return; end if;
  select array_agg('%' || replace(replace(replace(x, '\', '\\'), '%', '\%'), '_', '\_') || '%') into w from unnest(string_to_array(v, ' ')) x;
  v_phone := case when length(v_digits) >= 4 and v ~ '^[\d+ ().-]+$' then '%' || v_digits || '%' end;
  return query (select 'lead'::text, t.id, t.name, concat_ws(', ', nullif(t.phone, ''), nullif(t.email, ''), nullif(t.interest, '')) from public.leads t
    where t.tenant_id = p_tenant and (concat_ws(' ', t.name, t.email, t.city, t.interest) ilike all (w) or t.phone_key like v_phone) order by t.updated_at desc limit 6);
  return query (select 'task'::text, t.id, t.title, case when t.status = 'done' then 'Done' when t.due_day is not null then 'Due ' || to_char(t.due_day, 'FMDD Mon YYYY') else '' end from public.tasks t
    where t.tenant_id = p_tenant and concat_ws(' ', t.title, t.details) ilike all (w) order by t.status = 'done', t.updated_at desc limit 6);
  return query (select 'post'::text, t.id, t.title, coalesce(to_char(t.scheduled_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'), '') from public.social_posts t
    where t.tenant_id = p_tenant and t.status <> 'archived' and concat_ws(' ', t.title, t.brief ->> 'message') ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'poster'::text, t.id, t.name, ''::text from public.designs t
    where t.tenant_id = p_tenant and t.status <> 'archived' and concat_ws(' ', t.name, t.brief ->> 'message', t.brief ->> 'headline') ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'page'::text, t.id, t.name, '/p/' || t.slug from public.landing_pages t
    where t.tenant_id = p_tenant and concat_ws(' ', t.name, t.slug) ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'file'::text, t.id, t.name, initcap(t.kind) from public.brand_assets t
    where t.tenant_id = p_tenant and t.status = 'ready' and concat_ws(' ', t.name, t.about, array_to_string(t.tags, ' ')) ilike all (w) order by t.created_at desc limit 6);
  return query (select 'plan'::text, t.id, t.title, to_char(t.from_day, 'FMDD Mon YYYY') from public.calendar_entries t
    where t.tenant_id = p_tenant and concat_ws(' ', t.title, t.notes) ilike all (w) order by t.from_day desc limit 6);
  return query (select 'brand'::text, t.id, t.name, case when t.status = 'archived' then 'Archived' else '' end from public.brands t where t.tenant_id = p_tenant and t.name ilike all (w) order by t.status, t.name limit 6);
  return query (select 'project'::text, t.brand_id, t.name, b.name from public.projects t join public.brands b on b.id = t.brand_id where t.tenant_id = p_tenant and t.name ilike all (w) order by t.name limit 6);
  return query (select 'site'::text, t.id, regexp_replace(t.url, '^https?://(www\.)?', ''), ''::text from public.sites t where t.tenant_id = p_tenant and t.url ilike all (w) order by t.url limit 6);
  return query (select 'ticket'::text, t.id, t.subject, '#' || t.number from public.support_tickets t where t.tenant_id = p_tenant and concat_ws(' ', t.subject, '#' || t.number) ilike all (w) order by t.updated_at desc limit 6);
end $$;

-- ---------------------------------------------------------------- access
alter table public.media_folders enable row level security;
revoke all on public.media_folders from anon, authenticated;
grant all on public.media_folders to service_role;
grant select on public.media_folders to authenticated;
create policy media_folders_read on public.media_folders for select to authenticated using (app.can(tenant_id, 'creative.view', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('start_asset','pictures_only','require_media'))
       or (n.nspname = 'public' and p.proname in ('save_media_folder','delete_media_folder','save_asset','finish_asset','search_workspace')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname <> 'finish_asset' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('use-the-media-library', 'guides', 'Keep your files in the media library', 'Photos, logos, videos, sounds and PDFs in one place.', 15, 'Open Media library in your workspace. Photos and logos you added to a brand are already there.

## Add files

1. Choose the brand, and a folder if you use them.
2. Say what gives you the right to use the files. Only add files you may use.
3. Choose one or more files. Photos can be PNG, JPEG or WebP, up to 8 MB. Videos (MP4, WebM or MOV), sounds (MP3, M4A or WAV) and PDFs can be up to 50 MB each.

Your plan sets how much you can store in total.

## Find and organise

Search by name, description or tag, or filter by kind, brand and folder. Open a file to rename it, describe it, tag it, or note when your right to use it ends.

A picture used in a poster, post or landing page can’t be deleted. Its page shows where it is used.', true),
('search-your-workspace', 'guides', 'Find anything with search', 'Search leads, tasks, posts, files and pages together.', 16, 'Choose Search at the top of the menu, or press Ctrl and K (Command and K on a Mac).

Type two or more letters. You can search for leads by name, phone or email, and for tasks, posts, posters, landing pages, files, calendar entries, brands, websites and support tickets. Names of pages, such as Billing, work too.

You only see what you are allowed to open.', true)
on conflict (slug) do nothing;
