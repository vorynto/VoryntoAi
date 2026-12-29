-- Landing pages: a draft people edit, and published copies that never change. Visitors only ever get a published copy,
-- through the server. Enquiries go through the lead forms, so consent, duplicates and the lead allowance work as before.

create table public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null check (length(slug) between 3 and 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  draft jsonb not null,
  asset_ids uuid[] not null default '{}',
  version int not null default 1,          -- goes up on every save, so two editors cannot overwrite each other
  published_version_id uuid,
  published_draft int,                     -- the draft version that is live, to show "unpublished changes"
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  constraint landing_pages_slug_key unique (slug),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index landing_pages_list_idx on public.landing_pages (tenant_id, updated_at desc);
create trigger landing_pages_touch before update on public.landing_pages for each row execute function app.touch_updated_at();
create trigger landing_pages_lock_tenant before update on public.landing_pages for each row execute function app.lock_tenant_id();

create table public.landing_page_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  page_id uuid not null,
  number int not null,
  content jsonb not null,
  asset_ids uuid[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (page_id, number),
  unique (page_id, id),
  foreign key (tenant_id, page_id) references public.landing_pages (tenant_id, id) on delete cascade
);
create index landing_page_versions_assets_idx on public.landing_page_versions using gin (asset_ids);
create index landing_pages_assets_idx on public.landing_pages using gin (asset_ids);
alter table public.landing_pages add foreign key (id, published_version_id) references public.landing_page_versions (page_id, id) deferrable initially deferred;

-- Daily totals only. Nothing about who the visitor was.
create table public.landing_page_days (
  tenant_id uuid not null,
  page_id uuid not null,
  day date not null,
  views int not null default 0,
  clicks int not null default 0,
  enquiries int not null default 0,
  primary key (page_id, day),
  foreign key (tenant_id, page_id) references public.landing_pages (tenant_id, id) on delete cascade
);

-- ---------------------------------------------------------------- plan limit
insert into public.features (key, name, description, limit_type, unit, category, requires_feature, release_status, sort_order) values
  ('landing_pages', 'Published landing pages', 'Pages that are live at the same time. Drafts are free.', 'concurrent', 'pages', 'usage', 'module.landing_pages', 'available', 46);
create or replace function app.resource_count(p_tenant uuid, p_feature text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case p_feature
    when 'users' then (select count(*) from public.tenant_memberships where tenant_id = p_tenant and status = 'active')
                    + (select count(*) from public.invitations where tenant_id = p_tenant and status = 'pending' and expires_at > now())
    when 'brands' then (select count(*) from public.brands where tenant_id = p_tenant and status = 'active')
    when 'projects' then (select count(*) from public.projects where tenant_id = p_tenant and status = 'active')
    when 'landing_pages' then (select count(*) from public.landing_pages where tenant_id = p_tenant and published_version_id is not null)
    else 0 end
$$;
create trigger landing_pages_limit after update of published_version_id on public.landing_pages for each row
  when (old.published_version_id is null and new.published_version_id is not null) execute function app.enforce_resource_limit('landing_pages');

create or replace function app.protect_used_asset() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.brands where id = old.brand_id)
     and (exists (select 1 from public.design_versions where asset_ids @> array[old.id])
       or exists (select 1 from public.social_post_versions where asset_id = old.id)
       or exists (select 1 from public.landing_pages where asset_ids @> array[old.id])
       or exists (select 1 from public.landing_page_versions where asset_ids @> array[old.id])) then raise exception 'ASSET_IN_USE'; end if;
  return old;
end $$;

-- ---------------------------------------------------------------- what a page may contain
create function app.page_text(p jsonb, p_key text, p_max int) returns text language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(jsonb_typeof(p -> p_key), 'null') not in ('string','null') or length(trim(p ->> p_key)) > p_max then raise exception 'INVALID_PAGE'; end if;
  return coalesce(trim(p ->> p_key), '');
end $$;
create function app.page_id(p jsonb, p_key text) returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return nullif(app.page_text(p, p_key, 36), '')::uuid;
exception when invalid_text_representation then raise exception 'INVALID_PAGE';
end $$;
create function app.page_phone(p jsonb, p_key text) returns text language plpgsql immutable set search_path = '' as $$
declare v text := app.page_text(p, p_key, 30);
begin
  if v <> '' and app.phone_key(v) is null then raise exception 'INVALID_PHONE'; end if;
  return v;
end $$;

/* Rebuilds a page from the fields we know, so nothing else is ever stored or shown. Pictures must belong to the brand. */
create function app.clean_page(p_tenant uuid, p_brand uuid, p_content jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; i jsonb; v_items jsonb; v_sections jsonb := '[]'; v_images uuid[] := '{}'; v_type text; v_action text; v_target text; v_form uuid; v_forms int := 0; v_color text; v_image uuid;
begin
  if jsonb_typeof(p_content) is distinct from 'object' or octet_length(p_content::text) > 200000 or jsonb_typeof(p_content -> 'sections') is distinct from 'array'
     or jsonb_array_length(p_content -> 'sections') not between 1 and 20 then raise exception 'INVALID_PAGE'; end if;
  for s in select value from jsonb_array_elements(p_content -> 'sections') loop
    if jsonb_typeof(s) <> 'object' or jsonb_typeof(coalesce(s -> 'items', '[]')) <> 'array' or jsonb_array_length(coalesce(s -> 'items', '[]')) > 12 then raise exception 'INVALID_PAGE'; end if;
    v_type := app.page_text(s, 'type', 20); v_action := coalesce(nullif(app.page_text(s, 'action', 20), ''), 'none');
    if v_type not in ('hero','text','features','products','photos','testimonials','faq','cta','form') or v_action not in ('none','form','link','call','whatsapp') then raise exception 'INVALID_PAGE'; end if;
    v_target := case when v_action in ('call','whatsapp') then app.page_phone(s, 'target') when v_action = 'link' then app.page_text(s, 'target', 500) else '' end;
    -- Anything but a web address could run as code in the visitor's browser.
    if v_action = 'link' and v_target <> '' and v_target !~* '^https?://[^\s/"''<>\\]+[^\s"<>\\]*$' then raise exception 'INVALID_PAGE_LINK'; end if;
    v_form := case when v_type = 'form' then app.page_id(s, 'form') end;
    if v_type = 'form' then v_forms := v_forms + 1; end if;
    if v_form is not null and not exists (select 1 from public.lead_forms where id = v_form and tenant_id = p_tenant and brand_id = p_brand) then raise exception 'PAGE_FORM_NOT_FOUND'; end if;
    v_items := '[]';
    for i in select value from jsonb_array_elements(coalesce(s -> 'items', '[]')) loop
      if jsonb_typeof(i) <> 'object' then raise exception 'INVALID_PAGE'; end if;
      v_image := app.page_id(i, 'image'); if v_image is not null then v_images := v_images || v_image; end if;
      v_items := v_items || jsonb_build_object('title', app.page_text(i, 'title', 160), 'text', app.page_text(i, 'text', 1500), 'note', app.page_text(i, 'note', 120), 'image', v_image);
    end loop;
    v_image := app.page_id(s, 'image'); if v_image is not null then v_images := v_images || v_image; end if;
    v_sections := v_sections || jsonb_build_object('type', v_type, 'heading', app.page_text(s, 'heading', 160), 'text', app.page_text(s, 'text', 4000), 'image', v_image,
      'button', app.page_text(s, 'button', 40), 'action', v_action, 'target', v_target, 'form', v_form, 'items', v_items);
  end loop;
  if v_forms > 1 then raise exception 'INVALID_PAGE'; end if;
  if exists (select 1 from unnest(v_images) x where not exists (select 1 from public.brand_assets a where a.id = x and a.tenant_id = p_tenant and a.brand_id = p_brand)) then raise exception 'ASSET_NOT_FOUND'; end if;
  v_color := lower(app.page_text(p_content, 'color', 7));
  if v_color <> '' and v_color !~ '^#[0-9a-f]{6}$' then raise exception 'INVALID_PAGE'; end if;
  return jsonb_build_object('sections', v_sections, 'color', v_color, 'phone', app.page_phone(p_content, 'phone'), 'whatsapp', app.page_phone(p_content, 'whatsapp'),
    'title', app.page_text(p_content, 'title', 120), 'description', app.page_text(p_content, 'description', 300), 'index', coalesce(p_content -> 'index' = 'true', false));
end $$;
create function app.page_assets(p_content jsonb) returns uuid[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x::uuid), '{}') from (
    select s ->> 'image' from jsonb_array_elements(p_content -> 'sections') s
    union all select i ->> 'image' from jsonb_array_elements(p_content -> 'sections') s, jsonb_array_elements(s -> 'items') i) t(x) where x is not null
$$;

/* The page, locked, if this person may change it. Someone else's page looks the same as no page. */
create function app.open_page(p_page uuid) returns public.landing_pages language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages;
begin
  select * into p from public.landing_pages where id = p_page for update;
  if not found or not app.is_member(p.tenant_id) or not app.can_access_brand(p.tenant_id, p.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(p.tenant_id, 'landing_pages.manage', p.brand_id);
  return p;
end $$;

-- ---------------------------------------------------------------- editing
create function public.create_landing_page(p_tenant uuid, p_brand uuid, p_name text, p_slug text, p_content jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_id uuid; v_constraint text;
begin
  perform app.require_brand(p_tenant, 'landing_pages.manage', p_brand);
  if not exists (select 1 from public.brands where id = p_brand and tenant_id = p_tenant and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if (select count(*) from public.landing_pages where tenant_id = p_tenant) >= 200 then raise exception 'TOO_MANY_PAGES'; end if;
  v := app.clean_page(p_tenant, p_brand, p_content);
  insert into public.landing_pages (tenant_id, brand_id, name, slug, draft, asset_ids, created_by) values (p_tenant, p_brand, trim(p_name), p_slug, v, app.page_assets(v), auth.uid()) returning id into v_id;
  perform app.audit(p_tenant, 'landing_page.created', 'landing_page', v_id::text, jsonb_build_object('name', trim(p_name)));
  return v_id;
exception
  when unique_violation then raise exception 'PAGE_ADDRESS_TAKEN';
  when check_violation then get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'landing_pages_slug_check' then raise exception 'INVALID_PAGE_ADDRESS'; end if; raise exception 'PAGE_NAME_REQUIRED';
end $$;

create function public.save_landing_page(p_page uuid, p_version int, p_name text, p_slug text, p_content jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page); v jsonb; v_constraint text;
begin
  if p.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  if p.published_version_id is not null and p_slug is distinct from p.slug then raise exception 'PAGE_LIVE'; end if;
  v := app.clean_page(p.tenant_id, p.brand_id, p_content);
  if v = p.draft and trim(p_name) = p.name and p_slug = p.slug then return p.version; end if;
  update public.landing_pages set name = trim(p_name), slug = p_slug, draft = v, asset_ids = app.page_assets(v), version = version + 1,
    -- A new name alone is not an unpublished change.
    published_draft = case when v = p.draft and published_draft = version then version + 1 else published_draft end where id = p.id;
  return p.version + 1;
exception
  when unique_violation then raise exception 'PAGE_ADDRESS_TAKEN';
  when check_violation then get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'landing_pages_slug_check' then raise exception 'INVALID_PAGE_ADDRESS'; end if; raise exception 'PAGE_NAME_REQUIRED';
end $$;

/* Makes a copy of the draft and shows it to the public. Checks everything a visitor would trip over. */
create function public.publish_landing_page(p_page uuid, p_version int, p_testimonials_real boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page); v jsonb; s jsonb; v_id uuid; n int; v_has_form boolean;
begin
  if p.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  if not exists (select 1 from public.brands where id = p.brand_id and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
  if (select release_status from public.features where key = 'module.landing_pages') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  v := app.clean_page(p.tenant_id, p.brand_id, p.draft);
  if v #>> '{sections,0,heading}' = '' then raise exception 'PAGE_HEADING_REQUIRED'; end if;
  v_has_form := exists (select 1 from jsonb_array_elements(v -> 'sections') x where x ->> 'type' = 'form');
  for s in select value from jsonb_array_elements(v -> 'sections') loop
    if s ->> 'type' = 'form' and s ->> 'form' is null then raise exception 'PAGE_FORM_REQUIRED'; end if;
    if s ->> 'action' <> 'none' and s ->> 'button' = '' then raise exception 'PAGE_BUTTON_EMPTY'; end if;
    if s ->> 'action' = 'form' and not v_has_form then raise exception 'PAGE_BUTTON_NO_FORM'; end if;
    if s ->> 'action' in ('link','call','whatsapp') and s ->> 'target' = '' then raise exception 'PAGE_BUTTON_EMPTY'; end if;
    if s ->> 'type' = 'testimonials' and jsonb_array_length(s -> 'items') > 0 and p_testimonials_real is not true then raise exception 'TESTIMONIALS_UNCONFIRMED'; end if;
  end loop;
  select coalesce(max(number), 0) + 1 into n from public.landing_page_versions where page_id = p.id;
  insert into public.landing_page_versions (tenant_id, page_id, number, content, asset_ids, created_by) values (p.tenant_id, p.id, n, v, app.page_assets(v), auth.uid()) returning id into v_id;
  update public.landing_pages set published_version_id = v_id, published_draft = version, published_at = now() where id = p.id;
  delete from public.landing_page_versions where page_id = p.id and number <= n - 50;
  perform app.audit(p.tenant_id, 'landing_page.published', 'landing_page', p.id::text, jsonb_build_object('name', p.name, 'address', p.slug, 'version', n) || case when p_testimonials_real then '{"testimonials_confirmed":true}'::jsonb else '{}' end);
end $$;

create function public.unpublish_landing_page(p_page uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page);
begin
  if p.published_version_id is null then return; end if;
  update public.landing_pages set published_version_id = null, published_draft = null, published_at = null where id = p.id;
  perform app.audit(p.tenant_id, 'landing_page.unpublished', 'landing_page', p.id::text, jsonb_build_object('name', p.name));
end $$;

/* Puts an earlier published copy back into the draft. The live page does not change until it is published again. */
create function public.restore_landing_page(p_page uuid, p_from uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page); v jsonb;
begin
  select content into v from public.landing_page_versions where id = p_from and page_id = p.id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update public.landing_pages set draft = v, asset_ids = app.page_assets(v), version = version + 1, published_draft = case when published_version_id = p_from then version + 1 else published_draft end where id = p.id;
end $$;

create function public.delete_landing_page(p_page uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.open_page(p_page);
begin
  delete from public.landing_pages where id = p.id;
  perform app.audit(p.tenant_id, 'landing_page.deleted', 'landing_page', p.id::text, jsonb_build_object('name', p.name));
end $$;

-- ---------------------------------------------------------------- visitors (server only)
create function app.live_page(p_slug text) returns public.landing_pages language sql stable security definer set search_path = '' as $$
  select p.* from public.landing_pages p join public.brands b on b.id = p.brand_id and b.status = 'active'
  where p.slug = p_slug and p.published_version_id is not null and app.feature_access(p.tenant_id, 'module.landing_pages')
$$;

/* Null when there is no such page, {"live": false} when it is switched off for now. */
create function public.get_landing_page(p_slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages; b public.brands; v jsonb; f public.lead_forms;
begin
  select * into p from public.landing_pages where slug = p_slug and published_version_id is not null;
  if not found then return null; end if;
  if (app.live_page(p_slug)).id is null then return '{"live": false}'; end if;
  select * into b from public.brands where id = p.brand_id;
  select content into v from public.landing_page_versions where id = p.published_version_id;
  select x.* into f from jsonb_array_elements(v -> 'sections') s join public.lead_forms x on x.id = (s ->> 'form')::uuid;
  return jsonb_build_object('live', true, 'content', v, 'brand', b.name, 'company', (select name from public.tenants where id = p.tenant_id), 'color', b.primary_color,
    'logo', (select id from public.brand_assets where brand_id = b.id and kind = 'logo' order by created_at desc limit 1),
    'form', case when f.id is not null then public.get_lead_form(f.token) || jsonb_build_object('token', f.token) end);
end $$;

/* A picture is public only while a live page shows it. */
create function public.landing_page_asset(p_slug text, p_asset uuid) returns text language sql stable security definer set search_path = '' as $$
  select a.storage_path from app.live_page(p_slug) p join public.landing_page_versions v on v.id = p.published_version_id
  join public.brand_assets a on a.id = p_asset and a.brand_id = p.brand_id and (a.kind = 'logo' or v.asset_ids @> array[a.id])
$$;

create function app.count_page(p public.landing_pages, p_views int, p_clicks int, p_enquiries int) returns void language sql security definer set search_path = '' as $$
  insert into public.landing_page_days as d (tenant_id, page_id, day, views, clicks, enquiries) values (p.tenant_id, p.id, (now() at time zone 'Asia/Kolkata')::date, p_views, p_clicks, p_enquiries)
  on conflict (page_id, day) do update set views = d.views + excluded.views, clicks = d.clicks + excluded.clicks, enquiries = d.enquiries + excluded.enquiries
$$;
create function public.count_landing_event(p_slug text, p_kind text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.live_page(p_slug);
begin
  if p.id is not null and p_kind in ('view','click') then perform app.count_page(p, (p_kind = 'view')::int, (p_kind = 'click')::int, 0); end if;
end $$;

/* An enquiry from a page. The form must be the one that page shows. Without a campaign in the link, the page's name is the campaign. */
create function public.submit_landing_page(p_slug text, p_token text, p_lead jsonb, p_message text, p_consent text, p_utm jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.landing_pages := app.live_page(p_slug); v_ok boolean;
begin
  if p.id is null or not exists (select 1 from public.landing_page_versions v, jsonb_array_elements(v.content -> 'sections') s join public.lead_forms f on f.id = (s ->> 'form')::uuid
    where v.id = p.published_version_id and f.token = p_token) then return false; end if;
  v_ok := public.submit_lead_form(p_token, p_lead, p_message, p_consent, case when coalesce(p_utm ->> 'utm_campaign', '') = '' then coalesce(p_utm, '{}') || jsonb_build_object('utm_campaign', p.name) else p_utm end);
  if v_ok then perform app.count_page(p, 0, 0, 1); end if;
  return v_ok;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['landing_pages','landing_page_versions','landing_page_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('page_text','page_id','page_phone','clean_page','page_assets','open_page','live_page','count_page'))
       or (n.nspname = 'public' and p.proname in ('create_landing_page','save_landing_page','publish_landing_page','unpublish_landing_page','restore_landing_page','delete_landing_page',
         'get_landing_page','landing_page_asset','count_landing_event','submit_landing_page')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.create_landing_page(uuid, uuid, text, text, jsonb), public.save_landing_page(uuid, int, text, text, jsonb), public.publish_landing_page(uuid, int, boolean),
  public.unpublish_landing_page(uuid), public.restore_landing_page(uuid, uuid), public.delete_landing_page(uuid) to authenticated;
grant select on public.landing_pages, public.landing_page_versions, public.landing_page_days to authenticated;
create policy landing_pages_read on public.landing_pages for select to authenticated using (app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));
create policy landing_page_versions_read on public.landing_page_versions for select to authenticated using (exists (select 1 from public.landing_pages p where p.id = page_id));
create policy landing_page_days_read on public.landing_page_days for select to authenticated using (exists (select 1 from public.landing_pages p where p.id = page_id));

-- People who build pages need the brand's pictures and its enquiry forms, whatever else their role includes.
alter policy brand_assets_read on public.brand_assets using (app.can(tenant_id, 'creative.view', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));
alter policy brand_assets_insert on public.brand_assets with check (created_by = (select auth.uid()) and (app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id)));
alter policy brand_assets_delete on public.brand_assets using (app.can(tenant_id, 'creative.edit', brand_id) or app.can(tenant_id, 'brands.edit', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id));
alter policy lead_forms_read on public.lead_forms using (app.can(tenant_id, 'leads.manage', brand_id) or app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));

update public.features set release_status = 'beta', description = 'Campaign pages you build from ready-made sections, with enquiries going straight into your leads.' where key = 'module.landing_pages';
