-- Leads that arrive by themselves from Google lead forms, a company's own website or another system.
-- Each connection has an address and a key. Only the key's fingerprint is kept.
create table public.lead_sources (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  kind text not null check (kind in ('google_ads','api')),
  name text not null check (length(name) between 1 and 80),
  key_hash text not null,
  key_end text not null,                  -- the last four characters, so people can tell keys apart
  assigned_to uuid references public.profiles (id) on delete set null, -- null: people taking turns
  is_open boolean not null default true,
  last_at timestamptz,                    -- the latest call with the right key
  last_result text check (last_result in ('ok','test','same','limit','closed','invalid')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index lead_sources_list_idx on public.lead_sources (tenant_id, created_at desc);
create trigger lead_sources_lock_tenant before update on public.lead_sources for each row execute function app.lock_tenant_id();

-- What has already been taken in. The other side may send the same lead twice.
create table public.lead_receipts (
  tenant_id uuid not null,
  source_id uuid not null,
  external_id text not null check (length(external_id) between 1 and 200),
  lead_id uuid references public.leads (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (source_id, external_id),
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id) on delete cascade
);
create index lead_receipts_lead_idx on public.lead_receipts (lead_id) where lead_id is not null;
create index lead_receipts_tenant_idx on public.lead_receipts (tenant_id);

create function app.key_hash(p_key text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') $$;
create function app.open_lead_source(p_source uuid) returns public.lead_sources language plpgsql security definer set search_path = '' as $$
declare s public.lead_sources;
begin
  select * into s from public.lead_sources where id = p_source for update;
  if not found or not app.is_member(s.tenant_id) or not app.can_access_brand(s.tenant_id, s.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_crm(s.tenant_id, s.brand_id, 'leads.manage');
  return s;
end $$;

/* p_source null: a new connection. Answers with its key, which is never shown again. */
create function public.save_lead_source(p_tenant uuid, p_source uuid, p_brand uuid, p_kind text, p_name text, p_assign_to uuid, p_open boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.lead_sources; v_key text; v_name text := trim(coalesce(p_name, ''));
begin
  if length(v_name) not between 1 and 80 then raise exception 'SOURCE_NAME_REQUIRED'; end if;
  if p_source is not null then
    s := app.open_lead_source(p_source); if s.tenant_id <> p_tenant then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  else
    if p_brand is null or p_kind is null or p_kind not in ('google_ads','api') then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    perform app.require_crm(p_tenant, p_brand, 'leads.manage');
  end if;
  if p_assign_to is not null and not app.can_hold_lead(p_tenant, p_assign_to, coalesce(s.brand_id, p_brand)) then raise exception 'INVALID_ASSIGNEE'; end if;
  if p_source is null then
    perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':lead-sources', 0));
    if (select count(*) from public.lead_sources where tenant_id = p_tenant) >= 30 then raise exception 'TOO_MANY_SOURCES'; end if;
    v_key := encode(extensions.gen_random_bytes(20), 'hex'); -- 40 characters, well within Google's limit
    insert into public.lead_sources (tenant_id, brand_id, kind, name, key_hash, key_end, assigned_to, is_open, created_by)
      values (p_tenant, p_brand, p_kind, v_name, app.key_hash(v_key), right(v_key, 4), p_assign_to, true, auth.uid()) returning * into s;
  else update public.lead_sources set name = v_name, assigned_to = p_assign_to, is_open = coalesce(p_open, false) where id = s.id; end if;
  perform app.audit(p_tenant, case when p_source is null then 'lead_source.created' else 'lead_source.updated' end, 'lead_source', s.id::text, jsonb_build_object('name', v_name, 'kind', s.kind));
  return jsonb_build_object('id', s.id, 'key', v_key);
end $$;
create function public.new_lead_source_key(p_source uuid) returns text language plpgsql security definer set search_path = '' as $$
declare s public.lead_sources := app.open_lead_source(p_source); v_key text := encode(extensions.gen_random_bytes(20), 'hex');
begin
  update public.lead_sources set key_hash = app.key_hash(v_key), key_end = right(v_key, 4) where id = s.id;
  perform app.audit(s.tenant_id, 'lead_source.new_key', 'lead_source', s.id::text, jsonb_build_object('name', s.name));
  return v_key;
end $$;
create function public.delete_lead_source(p_source uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.lead_sources := app.open_lead_source(p_source);
begin
  delete from public.lead_sources where id = s.id;
  perform app.audit(s.tenant_id, 'lead_source.deleted', 'lead_source', s.id::text, jsonb_build_object('name', s.name));
end $$;

/* One lead from outside. Answers: ok, same (had it already), test, closed, limit, invalid, or unknown for a wrong address or key.
   p_consent empty means nobody said the person agreed, so that stays unknown. */
create function public.receive_lead(p_source uuid, p_kind text, p_key text, p_external text, p_lead jsonb, p_from text, p_message text, p_consent text, p_test boolean) returns text language plpgsql security definer set search_path = '' as $$
declare s public.lead_sources; l public.leads; e record; v jsonb; v_id uuid; a bigint; v_result text; v_agreed boolean := coalesce(trim(p_consent), '') <> ''; v_from text; v_external text := nullif(left(trim(coalesce(p_external, '')), 200), '');
begin
  select * into s from public.lead_sources where id = p_source and kind = p_kind and key_hash = app.key_hash(p_key) for update;
  if not found then return 'unknown'; end if;
  v_from := case when s.kind = 'google_ads' then 'google_ads' when p_from in ('phone','whatsapp','walk_in','referral','website','social','meta_ads','google_ads','event','other') then p_from else 'website' end;
  select * into e from app.resolve_entitlements(s.tenant_id) where feature_key = 'leads';
  v_result := case when not s.is_open or not exists (select 1 from public.brands where id = s.brand_id and status = 'active') or (select status from public.tenants where id = s.tenant_id) <> 'active' then 'closed'
    when p_test then 'test'
    when v_external is not null and exists (select 1 from public.lead_receipts where source_id = s.id and external_id = v_external) then 'same'
    when e.state = 'limit_reached' then 'limit' when not coalesce(e.can_consume, false) then 'closed' end;
  if v_result is null then
    begin
      v := app.clean_lead(p_lead || '{"value_minor":null}');
      perform app.lock_leads(s.tenant_id);
      v_id := app.same_lead(s.tenant_id, s.brand_id, v ->> 'phone_key', v ->> 'email');
      if v_id is not null then
        -- As with enquiry forms: only gaps are filled, and "asked not to be contacted" stays.
        update public.leads set email = case when email = '' then v ->> 'email' else email end, city = case when city = '' then v ->> 'city' else city end, interest = case when interest = '' then v ->> 'interest' else interest end,
          consent = case when consent = 'declined' or not v_agreed then consent else 'granted' end, consent_at = case when consent = 'declined' or not v_agreed then consent_at else now() end where id = v_id returning * into l;
        a := app.log_lead(l, 'enquiry', p_message, jsonb_build_object('form', s.name, 'name', v ->> 'name', 'interest', v ->> 'interest', 'consent', left(p_consent, 500)));
      else
        l := app.insert_lead(s.tenant_id, s.brand_id, v, v_from, case when v_agreed then 'granted' else 'unknown' end,
          case when s.assigned_to is not null and app.can_hold_lead(s.tenant_id, s.assigned_to, s.brand_id) then s.assigned_to else app.next_in_rotation(s.tenant_id, s.brand_id) end, null, '{}');
        perform app.count_leads(s.tenant_id, 1, 'lead:' || l.id);
        a := app.log_lead(l, 'created', p_message, jsonb_build_object('source', v_from, 'through', s.name, 'consent', left(p_consent, 500)));
        perform app.audit(s.tenant_id, 'lead.received', 'lead', l.id::text, jsonb_build_object('lead_source', s.id));
      end if;
      if v_external is not null then insert into public.lead_receipts (tenant_id, source_id, external_id, lead_id) values (s.tenant_id, s.id, v_external, l.id); end if;
      perform app.notify_lead(l, coalesce(l.assigned_to, s.created_by), 'lead_new', 'lead-new:' || a);
      v_result := 'ok';
    exception when raise_exception or insufficient_privilege then
      v_result := case when sqlerrm like 'LIMIT_REACHED%' then 'limit' when sqlerrm like 'FEATURE_LOCKED%' then 'closed' when sqlerrm ~ '^(INVALID_|LEAD_)' then 'invalid' end;
      if v_result is null then raise; end if;
    end;
  end if;
  if v_result = 'limit' then
    perform app.enqueue_email('lead-limit:' || s.tenant_id || ':' || extract(epoch from e.period_start)::bigint, p.email, 'lead_limit', jsonb_build_object('company', t.name, 'slug', t.slug))
      from public.tenant_memberships m join public.profiles p on p.id = m.user_id join public.tenants t on t.id = m.tenant_id where m.tenant_id = s.tenant_id and m.is_owner and m.status = 'active' limit 1;
  end if;
  update public.lead_sources set last_at = now(), last_result = v_result where id = s.id;
  return v_result;
end $$;

alter table public.lead_sources enable row level security;
alter table public.lead_receipts enable row level security;
revoke all on public.lead_sources, public.lead_receipts from anon, authenticated;
grant all on public.lead_sources, public.lead_receipts to service_role;
grant select (id, tenant_id, brand_id, kind, name, key_end, assigned_to, is_open, last_at, last_result, created_by, created_at) on public.lead_sources to authenticated;
create policy lead_sources_read on public.lead_sources for select to authenticated using (app.can(tenant_id, 'leads.manage', brand_id) or app.has_support_access(tenant_id));
revoke all on function app.key_hash(text), app.open_lead_source(uuid), public.save_lead_source(uuid, uuid, uuid, text, text, uuid, boolean), public.new_lead_source_key(uuid), public.delete_lead_source(uuid),
  public.receive_lead(uuid, text, text, text, jsonb, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.save_lead_source(uuid, uuid, uuid, text, text, uuid, boolean), public.new_lead_source_key(uuid), public.delete_lead_source(uuid) to authenticated;
grant execute on function public.receive_lead(uuid, text, text, text, jsonb, text, text, text, boolean) to service_role;

insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values
('leads-from-other-places', 'guides', 'Bring leads in from Google Ads and other systems', 'Connect a Google lead form, your own website or a service such as Zapier.', 'New leads can arrive by themselves, go to the right person and start your automations.

Open Leads, then Connections, and add one. You get an address and a key. The key is shown once, so copy it straight away.

## Google lead forms

1. In Google Ads, open your lead form and find Webhook integration under Other data integration options.
2. Paste the address as the webhook URL, and the key.
3. Press Send test data. The connection here then says the test arrived. A test never makes a lead.

## Your own website or another system

Give the address and key to whoever looks after it. The Connections page shows them what to send. Services such as Zapier and Make can send leads from Facebook and Instagram lead forms in the same way.

## When a lead is turned away

If you have used every new lead in your plan this month, the connection says so. Google Ads keeps its leads for a while, and you can download them there.', true, 60)
on conflict (slug) do nothing;
