-- A company's own web address for its landing pages, such as offers.theirshop.com.
-- They prove the name is theirs with a DNS record. Only the server reads DNS, so nobody can claim a proof they don't have.
insert into public.features (key, name, description, limit_type, unit, category, requires_feature, release_status, sort_order)
  values ('custom_domains', 'Own web addresses', 'Landing pages at the company''s own web address.', 'concurrent', 'addresses', 'usage', 'module.landing_pages', 'beta', 47) on conflict (key) do nothing;

create table public.page_domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  host text not null check (length(host) <= 253 and host ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}([a-z]{2,63}|xn--[a-z0-9-]{1,59})$'),
  token text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  -- waiting: no proof yet. proven: theirs, not connected to our hosting yet. lost: someone else proved it later. removed: staff still have to take it off our hosting.
  status text not null default 'waiting' check (status in ('waiting','proven','on','stopped','lost','removed')),
  home_page_id uuid,
  note text check (length(note) <= 1000),
  checked_at timestamptz,
  proven_at timestamptz,
  seen_at timestamptz, -- the last day a visitor arrived through it. Links use the address only after that.
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, home_page_id) references public.landing_pages (tenant_id, id) on delete set null (home_page_id)
);
create unique index page_domains_live_idx on public.page_domains (host) where status in ('proven','on','stopped');
create unique index page_domains_own_idx on public.page_domains (tenant_id, host) where status <> 'removed';
create index page_domains_brand_idx on public.page_domains (tenant_id, brand_id);
create index page_domains_home_idx on public.page_domains (tenant_id, home_page_id);
create index page_domains_person_idx on public.page_domains (created_by);
create trigger page_domains_touch before update on public.page_domains for each row execute function app.touch_updated_at();
create trigger page_domains_lock_tenant before update on public.page_domains for each row execute function app.lock_tenant_id();

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
select pg_temp.swap('app.resource_count(uuid,text)', array[['    when ''whatsapp_numbers'' then', '    when ''custom_domains'' then (select count(*) from public.page_domains where tenant_id = p_tenant and status <> ''removed'')' || chr(10) || '    when ''whatsapp_numbers'' then']]);
create constraint trigger page_domains_limit after insert on public.page_domains for each row execute function app.enforce_resource_limit('custom_domains');

/* Where a page is found on the company's own address, once that address is known to work. */
create function app.page_address(p public.landing_pages) returns text language sql stable security definer set search_path = '' as $$
  select 'https://' || d.host || case when d.home_page_id = p.id then '/' else '/' || p.slug end from public.page_domains d
  where d.tenant_id = p.tenant_id and d.brand_id = p.brand_id and d.status = 'on' and d.seen_at is not null and app.feature_access(d.tenant_id, 'custom_domains')
  order by d.home_page_id is not distinct from p.id desc, d.created_at limit 1
$$;
select pg_temp.swap('public.get_landing_page(text)', array[['''live'', true, ''content''', '''live'', true, ''address'', app.page_address(p), ''content''']]);
drop function pg_temp.swap(text, text[]);

/* Which page a visitor asked for. Null when this address, or this page on it, isn't ours to show. */
create function public.get_page_at(p_host text, p_path text) returns text language plpgsql security definer set search_path = '' as $$
declare d public.page_domains; v text;
begin
  select * into d from public.page_domains where host = lower(p_host) and status = 'on';
  if not found or not app.feature_access(d.tenant_id, 'custom_domains') then return null; end if;
  if d.seen_at is null or d.seen_at < now() - interval '1 day' then update public.page_domains set seen_at = now() where id = d.id; end if;
  select slug into v from public.landing_pages where tenant_id = d.tenant_id and brand_id = d.brand_id and case when coalesce(p_path, '') = '' then id = d.home_page_id else slug = p_path end;
  return v;
end $$;

create function app.open_domain(p_id uuid) returns public.page_domains language plpgsql security definer set search_path = '' as $$
declare d public.page_domains;
begin
  select * into d from public.page_domains where id = p_id and status <> 'removed' for update;
  if not found or not app.is_member(d.tenant_id) or not app.can_access_brand(d.tenant_id, d.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(d.tenant_id, 'landing_pages.manage', d.brand_id);
  return d;
end $$;
create function app.check_domain_home(d public.page_domains, p_home uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_home is not null and not exists (select 1 from public.landing_pages where id = p_home and tenant_id = d.tenant_id and brand_id = d.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end $$;
create function public.add_page_domain(p_tenant uuid, p_brand uuid, p_host text, p_home uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v text := lower(trim(trailing '.' from trim(coalesce(p_host, '')))); d public.page_domains;
begin
  perform app.require_brand(p_tenant, 'landing_pages.manage', p_brand);
  if not app.feature_access(p_tenant, 'custom_domains') then raise exception 'FEATURE_LOCKED:custom_domains' using errcode = '42501'; end if;
  if length(v) > 253 or v !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$' then raise exception 'INVALID_ADDRESS'; end if;
  if v ~ '(^|\.)(vorynto\.com|vercel\.app|vercel\.com|supabase\.co|localhost|local|internal|invalid|onion|arpa)$' then raise exception 'ADDRESS_RESERVED'; end if;
  -- Without a first part it is their main website, which these records would take offline.
  if v !~ '\..+\.' then raise exception 'ADDRESS_NEEDS_PART'; end if;
  if exists (select 1 from public.page_domains where tenant_id = p_tenant and host = v and status <> 'removed') then raise exception 'ADDRESS_EXISTS'; end if;
  d.tenant_id := p_tenant; d.brand_id := p_brand; perform app.check_domain_home(d, p_home);
  insert into public.page_domains (tenant_id, brand_id, host, home_page_id, created_by) values (p_tenant, p_brand, v, p_home, auth.uid()) returning * into d;
  perform app.audit(p_tenant, 'page_address.added', 'page_domain', d.id::text, jsonb_build_object('host', v));
  return d.id;
end $$;
create function public.set_page_domain_home(p_domain uuid, p_home uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.page_domains := app.open_domain(p_domain);
begin
  perform app.check_domain_home(d, p_home); update public.page_domains set home_page_id = p_home where id = d.id;
  perform app.audit(d.tenant_id, 'page_address.home_changed', 'page_domain', d.id::text, jsonb_build_object('host', d.host, 'page', p_home));
end $$;
/* Returns what was removed, so the server can also take it off our hosting. */
create function public.remove_page_domain(p_domain uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.page_domains := app.open_domain(p_domain);
begin
  if d.status = 'stopped' then raise exception 'ADDRESS_BLOCKED'; end if;
  if d.status in ('proven','on') then update public.page_domains set status = 'removed' where id = d.id; else delete from public.page_domains where id = d.id; end if;
  perform app.audit(d.tenant_id, 'page_address.removed', 'page_domain', d.id::text, jsonb_build_object('host', d.host));
  return jsonb_build_object('id', d.id, 'host', d.host, 'hosted', d.status in ('proven','on'));
end $$;
/* The person asks for a look. The server then reads DNS and reports with page_domain_checked. */
create function public.check_page_domain(p_domain uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.page_domains := app.open_domain(p_domain);
begin
  if d.status not in ('waiting','lost') then raise exception 'ADDRESS_ALREADY_PROVEN'; end if;
  if d.checked_at > now() - interval '5 seconds' then raise exception 'TRY_AGAIN_SOON'; end if;
  update public.page_domains set checked_at = now() where id = d.id;
  return jsonb_build_object('id', d.id, 'host', d.host, 'token', d.token);
end $$;
/* Whoever controls the name now wins: a later proof replaces an earlier owner's. */
create function public.page_domain_checked(p_domain uuid, p_found boolean) returns text language plpgsql security definer set search_path = '' as $$
declare d public.page_domains; o public.page_domains;
begin
  select * into d from public.page_domains where id = p_domain;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_found is not true then return d.status; end if;
  perform pg_advisory_xact_lock(hashtextextended('page-domain:' || d.host, 0));
  select * into d from public.page_domains where id = p_domain for update;
  if d.status not in ('waiting','lost') then return d.status; end if;
  select * into o from public.page_domains where host = d.host and id <> d.id and status in ('proven','on','stopped') for update;
  if o.status = 'stopped' then raise exception 'ADDRESS_BLOCKED'; end if;
  if o.id is not null then
    update public.page_domains set status = 'lost', seen_at = null where id = o.id;
    perform app.audit(o.tenant_id, 'page_address.lost', 'page_domain', o.id::text, jsonb_build_object('host', o.host), 'system');
    perform app.email_owners(o.tenant_id, 'page-address-lost:' || o.id || ':' || extract(epoch from now())::bigint, 'page_address_off', jsonb_build_object('host', o.host, 'why', 'lost'));
  end if;
  delete from public.page_domains where host = d.host and status = 'removed';
  update public.page_domains set status = 'proven', proven_at = now(), note = null where id = d.id;
  perform app.audit(d.tenant_id, 'page_address.proven', 'page_domain', d.id::text, jsonb_build_object('host', d.host), 'system');
  return 'proven';
end $$;
/* p_done: our hosting took the name by itself. Otherwise staff are asked to add it. */
create function public.page_domain_hosted(p_domain uuid, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare d public.page_domains;
begin
  select * into d from public.page_domains where id = p_domain for update;
  if d.status = 'removed' and p_done then delete from public.page_domains where id = d.id; return; end if;
  if d.status is distinct from 'proven' then return; end if;
  if p_done then
    update public.page_domains set status = 'on' where id = d.id;
    perform app.email_owners(d.tenant_id, 'page-address-on:' || d.id || ':' || extract(epoch from now())::bigint, 'page_address_on', jsonb_build_object('host', d.host));
  else
    perform app.enqueue_email('page-address-ready:' || d.id || ':' || d.proven_at::date || ':' || u.id, u.email, 'page_address_ready', jsonb_build_object('host', d.host))
      from public.platform_staff s join public.profiles u on u.id = s.user_id
      where s.role = 'super_admin' or exists (select 1 from public.platform_role_permissions r where r.role = s.role and r.permission = 'pages.review');
  end if;
end $$;
create function public.admin_page_domains() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform('pages.review');
  return coalesce((select jsonb_agg(x order by x ->> 'changed' desc) from (select jsonb_build_object('id', d.id, 'host', d.host, 'status', d.status, 'company', t.name, 'note', d.note, 'seen', d.seen_at, 'changed', d.updated_at) x
    from public.page_domains d join public.tenants t on t.id = d.tenant_id where d.status in ('proven','on','stopped','removed') order by d.updated_at desc limit 200) q), '[]');
end $$;
/* p_do: 'connected' after adding it to our hosting, 'stop' takes it offline, 'allow' brings it back, 'cleared' after taking a removed one off our hosting. */
create function public.admin_page_domain(p_domain uuid, p_do text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare d public.page_domains; v text := trim(coalesce(p_note, ''));
begin
  perform app.require_platform('pages.review');
  select * into d from public.page_domains where id = p_domain for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if not (case p_do when 'connected' then d.status = 'proven' when 'stop' then d.status in ('proven','on') when 'allow' then d.status = 'stopped' when 'cleared' then d.status = 'removed' else false end) then raise exception 'INVALID_INPUT'; end if;
  if p_do in ('stop','allow') and length(v) < 10 then raise exception 'REASON_REQUIRED'; end if;
  if p_do in ('connected','cleared') then perform public.page_domain_hosted(d.id, true);
  elsif p_do = 'stop' then
    update public.page_domains set status = 'stopped', note = left(v, 1000) where id = d.id;
    perform app.email_owners(d.tenant_id, 'page-address-off:' || d.id || ':' || extract(epoch from now())::bigint, 'page_address_off', jsonb_build_object('host', d.host, 'why', 'stopped', 'note', left(v, 1000)));
  else update public.page_domains set status = 'proven', note = null where id = d.id; end if; -- connected again by hand, after a look
  perform app.audit(d.tenant_id, 'page_address.' || case p_do when 'stop' then 'stopped' when 'allow' then 'allowed_again' else p_do end, 'page_domain', d.id::text, jsonb_build_object('host', d.host, 'note', left(v, 1000)), 'platform_staff');
end $$;

alter table public.page_domains enable row level security;
revoke all on public.page_domains from anon, authenticated;
grant all on public.page_domains to service_role;
grant select on public.page_domains to authenticated;
create policy page_domains_read on public.page_domains for select to authenticated using (app.can(tenant_id, 'landing_pages.manage', brand_id) or app.has_support_access(tenant_id));
revoke execute on function app.page_address(public.landing_pages), app.open_domain(uuid), app.check_domain_home(public.page_domains, uuid), public.get_page_at(text, text), public.add_page_domain(uuid, uuid, text, uuid), public.set_page_domain_home(uuid, uuid), public.remove_page_domain(uuid), public.check_page_domain(uuid),
  public.page_domain_checked(uuid, boolean), public.page_domain_hosted(uuid, boolean), public.admin_page_domains(), public.admin_page_domain(uuid, text, text) from public, anon, authenticated;
grant execute on function public.get_page_at(text, text), public.page_domain_checked(uuid, boolean), public.page_domain_hosted(uuid, boolean) to service_role;
grant execute on function public.add_page_domain(uuid, uuid, text, uuid), public.set_page_domain_home(uuid, uuid), public.remove_page_domain(uuid), public.check_page_domain(uuid), public.admin_page_domains(), public.admin_page_domain(uuid, text, text) to authenticated, service_role;

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('your-own-web-address', 'guides', 'Use your own web address', 'Show landing pages at a name you own, such as offers.yourshop.com.', 41, 'Your plan needs to include own web addresses. You also need a name you already own, and a login where you bought it.

1. Open Landing Page Builder, then Your own web address.
2. Type the address with something in front of your main name, such as offers.yourshop.com. Your main website stays as it is.
3. Copy the two records shown into the DNS settings where you bought the name.
4. Come back and press Check my records. New records can take from a few minutes to a day to appear.

Once we see that the name is yours, we connect it and tell you when it is on.

**What visitors see**

- The address by itself opens the page you choose as the first page.
- Your brand''s other live pages open at their own name after the slash.
- The old links on our site keep working.

Keep both records in place. If you let the name go and someone else proves it is theirs, it stops working for you.', true)
on conflict (slug) do nothing;
