-- Leads: one pipeline per company, who may see which lead, duplicate matching, fair assignment, follow-ups,
-- CSV import and export, and public enquiry forms. Personal data never goes into the audit log.

create table public.lead_stages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  kind text not null default 'open' check (kind in ('open','won','lost')),
  sort_order int not null,
  unique (tenant_id, id)
);
create unique index lead_stages_one_end on public.lead_stages (tenant_id, kind) where kind <> 'open';

create table public.lead_forms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  title text not null check (length(trim(title)) between 1 and 120),
  intro text not null default '' check (length(intro) <= 600),
  options text[] not null default '{}' check (cardinality(options) <= 20),
  thanks text not null default '' check (length(thanks) <= 300),
  assigned_to uuid references public.profiles (id) on delete set null,   -- null: take turns
  is_open boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create trigger lead_forms_touch before update on public.lead_forms for each row execute function app.touch_updated_at();
create trigger lead_forms_lock_tenant before update on public.lead_forms for each row execute function app.lock_tenant_id();

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  phone text not null default '' check (length(phone) <= 30),
  phone_key text,                         -- digits with country code, used to spot the same person
  email text not null default '' check (length(email) <= 254),
  city text not null default '' check (length(city) <= 120),
  interest text not null default '' check (length(interest) <= 200),
  value_minor bigint check (value_minor between 0 and 100000000000000),
  source text not null check (source in ('form','phone','whatsapp','walk_in','referral','website','social','meta_ads','google_ads','event','other')),
  campaign text not null default '' check (length(campaign) <= 120),
  ad_set text not null default '' check (length(ad_set) <= 120),
  ad text not null default '' check (length(ad) <= 120),
  utm jsonb not null default '{}',
  form_id uuid,
  stage_id uuid not null,
  stage_changed_at timestamptz not null default now(),
  lost_reason text not null default '' check (length(lost_reason) <= 300),
  assigned_to uuid references public.profiles (id) on delete set null,
  consent text not null default 'unknown' check (consent in ('unknown','granted','declined')),
  consent_at timestamptz,
  last_contact_at timestamptz,
  follow_up_at timestamptz,
  follow_up_note text not null default '' check (length(follow_up_note) <= 300),
  reminded_at timestamptz,
  version int not null default 1,         -- goes up when the details are edited, so two editors cannot overwrite each other
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (phone_key is not null or email <> ''),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, stage_id) references public.lead_stages (tenant_id, id),
  foreign key (form_id) references public.lead_forms (id) on delete set null
);
create index leads_stage_idx on public.leads (tenant_id, stage_id, created_at desc);
create index leads_created_idx on public.leads (tenant_id, created_at desc);
create index leads_assigned_idx on public.leads (tenant_id, assigned_to);
create index leads_phone_idx on public.leads (tenant_id, brand_id, phone_key) where phone_key is not null;
create index leads_email_idx on public.leads (tenant_id, brand_id, email) where email <> '';
create index leads_follow_up_idx on public.leads (follow_up_at) where follow_up_at is not null;
create trigger leads_touch before update on public.leads for each row execute function app.touch_updated_at();
create trigger leads_lock_tenant before update on public.leads for each row execute function app.lock_tenant_id();

create table public.lead_activities (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  lead_id uuid not null,
  kind text not null check (kind in ('created','enquiry','note','call','whatsapp','email','meeting','stage','assigned','follow_up','consent','edited')),
  body text not null default '' check (length(body) <= 2000),
  meta jsonb not null default '{}',
  actor_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, id desc);

-- People who take new leads in turn.
create table public.lead_rotation (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_assigned_at timestamptz,
  primary key (tenant_id, user_id)
);

-- ---------------------------------------------------------------- default pipeline for every company
create function app.seed_lead_stages() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lead_stages (tenant_id, name, kind, sort_order) select new.id, v.* from (values
    ('New','open',1), ('Contacted','open',2), ('Qualified','open',3), ('Appointment scheduled','open',4), ('Proposal shared','open',5),
    ('Negotiation','open',6), ('Converted','won',7), ('Lost','lost',8)) v(name, kind, sort_order);
  return null;
end $$;
create trigger tenants_lead_stages after insert on public.tenants for each row execute function app.seed_lead_stages();
insert into public.lead_stages (tenant_id, name, kind, sort_order) select t.id, v.* from public.tenants t cross join (values
  ('New','open',1), ('Contacted','open',2), ('Qualified','open',3), ('Appointment scheduled','open',4), ('Proposal shared','open',5),
  ('Negotiation','open',6), ('Converted','won',7), ('Lost','lost',8)) v(name, kind, sort_order);

-- ---------------------------------------------------------------- permissions
insert into public.permissions (key, module, description, feature_key, sort_order) values
  ('leads.view_all', 'CRM', 'See everyone’s leads, not only their own', 'module.crm', 33),
  ('leads.manage',   'CRM', 'Assign, import and delete leads, and set up the pipeline and forms', 'module.crm', 35);
update public.permissions set description = 'View their own leads' where key = 'leads.view';
update public.role_templates set permissions = permissions || array['leads.view_all','leads.manage'] where key in ('company_admin','marketing_manager','sales_manager');
update public.role_templates set permissions = permissions || array['leads.view_all'] where key in ('team_leader','meta_ads_specialist','google_ads_specialist','support_executive');
insert into public.role_permissions (tenant_id, role_id, permission_key)
  select r.tenant_id, r.id, p from public.roles r join public.role_templates t on t.key = r.key cross join unnest(t.permissions) p
  where r.is_system and p in ('leads.view_all','leads.manage')
    and exists (select 1 from public.role_permissions x where x.role_id = r.id and x.permission_key = 'leads.view') on conflict do nothing;

/* Brands whose leads the caller may read: all of them (p_all), or only the ones assigned to them. Evaluated once per query. */
create function app.lead_brands(p_all boolean) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.id), '{}') from public.brands b where
    exists (select 1 from public.tenant_memberships m where m.tenant_id = b.tenant_id and m.user_id = (select auth.uid()) and m.status = 'active'
      and (m.is_owner or (
        exists (select 1 from public.role_permissions p where p.role_id = m.role_id and p.permission_key = 'leads.view')
        and (not p_all or exists (select 1 from public.role_permissions p where p.role_id = m.role_id and p.permission_key = 'leads.view_all'))
        and (m.all_brands or exists (select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = b.id)))))
    or (p_all and app.has_support_access(b.tenant_id))
$$;
/* May this person be given a lead of this brand? */
create function app.can_hold_lead(p_tenant uuid, p_user uuid, p_brand uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.user_has_permission(p_user, p_tenant, 'leads.edit') and app.user_has_permission(p_user, p_tenant, 'leads.view')
    and exists (select 1 from public.tenant_memberships m where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active'
      and (m.is_owner or m.all_brands or exists (select 1 from public.membership_brand_access a where a.membership_id = m.id and a.brand_id = p_brand)))
$$;

-- ---------------------------------------------------------------- helpers
/* The same number typed differently gives the same key. A number without a country code is taken to be Indian. */
create function app.phone_key(p_phone text) returns text language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); v_international boolean := trim(coalesce(p_phone, '')) ~ '^(\+|00)';
begin
  if d ~ '^00' then d := substr(d, 3); end if;
  if not v_international then
    if d ~ '^0\d{10}$' then d := '91' || substr(d, 2); elsif d ~ '^\d{10}$' then d := '91' || d; end if;
  end if;
  return case when length(d) between 7 and 15 then d end;
end $$;

/* Trims and checks what was typed. Raises a code the interface can explain. */
create function app.clean_lead(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare v jsonb := '{}'; k text; t text; v_max int;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'INVALID_LEAD'; end if;
  foreach k in array array['name','phone','email','city','interest','campaign','ad_set','ad'] loop
    t := trim(regexp_replace(coalesce(p ->> k, ''), '[[:cntrl:]]+', ' ', 'g'));
    v_max := case k when 'phone' then 30 when 'email' then 254 when 'interest' then 200 else 120 end;
    if length(t) > v_max then raise exception 'INVALID_LEAD'; end if;
    v := v || jsonb_build_object(k, case k when 'email' then lower(t) else t end);
  end loop;
  if v ->> 'name' = '' then raise exception 'LEAD_NAME_REQUIRED'; end if;
  if v ->> 'phone' <> '' and app.phone_key(v ->> 'phone') is null then raise exception 'INVALID_PHONE'; end if;
  if v ->> 'email' <> '' and v ->> 'email' !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$' then raise exception 'INVALID_EMAIL'; end if;
  if v ->> 'phone' = '' and v ->> 'email' = '' then raise exception 'LEAD_CONTACT_REQUIRED'; end if;
  t := nullif(trim(p ->> 'value_minor'), '');
  if t is not null and (t !~ '^\d{1,15}$' or t::bigint > 100000000000000) then raise exception 'INVALID_LEAD_VALUE'; end if;
  return v || jsonb_build_object('phone_key', app.phone_key(v ->> 'phone'), 'value_minor', t::bigint);
end $$;

create function app.log_lead(p_lead public.leads, p_kind text, p_body text, p_meta jsonb) returns bigint language sql security definer set search_path = '' as $$
  insert into public.lead_activities (tenant_id, lead_id, kind, body, meta, actor_user_id)
  values (p_lead.tenant_id, p_lead.id, p_kind, left(trim(coalesce(p_body, '')), 2000), coalesce(p_meta, '{}'), auth.uid()) returning id
$$;

/* An open lead for the same person and brand. A converted or lost one does not count: they may be a customer again. */
create function app.same_lead(p_tenant uuid, p_brand uuid, p_phone_key text, p_email text) returns uuid language sql stable security definer set search_path = '' as $$
  select l.id from public.leads l join public.lead_stages s on s.id = l.stage_id
  where l.tenant_id = p_tenant and l.brand_id = p_brand and s.kind = 'open'
    and (l.phone_key = p_phone_key or (p_email <> '' and l.email = p_email))
  order by (l.phone_key = p_phone_key) desc nulls last, l.created_at limit 1
$$;

/* Whoever has waited longest, among those who can still hold this brand's leads. */
create function app.next_in_rotation(p_tenant uuid, p_brand uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select user_id into v from public.lead_rotation where tenant_id = p_tenant and app.can_hold_lead(p_tenant, user_id, p_brand)
    order by last_assigned_at nulls first, user_id limit 1;
  update public.lead_rotation set last_assigned_at = clock_timestamp() where tenant_id = p_tenant and user_id = v;
  return v;
end $$;

create function app.insert_lead(p_tenant uuid, p_brand uuid, v jsonb, p_source text, p_consent text, p_assigned uuid, p_form uuid, p_utm jsonb) returns public.leads
language plpgsql security definer set search_path = '' as $$
declare l public.leads;
begin
  insert into public.leads (tenant_id, brand_id, name, phone, phone_key, email, city, interest, value_minor, source, campaign, ad_set, ad, utm, form_id, stage_id,
                            assigned_to, consent, consent_at, created_by)
  values (p_tenant, p_brand, v ->> 'name', v ->> 'phone', v ->> 'phone_key', v ->> 'email', v ->> 'city', v ->> 'interest', (v ->> 'value_minor')::bigint,
          p_source, v ->> 'campaign', v ->> 'ad_set', v ->> 'ad', p_utm, p_form,
          (select id from public.lead_stages where tenant_id = p_tenant and kind = 'open' order by sort_order limit 1),
          p_assigned, p_consent, case when p_consent <> 'unknown' then now() end, auth.uid()) returning * into l;
  return l;
end $$;

/* Counts new leads against the monthly allowance. */
create function app.count_leads(p_tenant uuid, p_amount bigint, p_key text) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.reserve_usage(p_tenant, 'leads', p_amount, p_key, 3600);
  if not (r ->> 'ok')::boolean then
    if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:leads:%', r ->> 'remaining'; end if;
    raise exception 'FEATURE_LOCKED:leads:%', r ->> 'reason' using errcode = '42501';
  end if;
  perform public.consume_usage((r ->> 'reservation_id')::uuid, null);
end $$;

create function app.lock_leads(p_tenant uuid) returns void language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':leads', 0))
$$;

/* Locks a lead the caller may see, and checks they may do this to it. */
create function app.open_lead(p_lead uuid, p_permission text) returns public.leads language plpgsql security definer set search_path = '' as $$
declare l public.leads;
begin
  select * into l from public.leads where id = p_lead for update;
  if not found or not app.is_member(l.tenant_id)
     or not (l.brand_id = any (app.lead_brands(true)) or (l.assigned_to = auth.uid() and l.brand_id = any (app.lead_brands(false)))) then raise exception 'NOT_FOUND'; end if;
  perform app.require_brand(l.tenant_id, p_permission, l.brand_id);
  return l;
end $$;

create function app.require_crm(p_tenant uuid, p_brand uuid, p_permission text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, p_permission, p_brand);
  if (select release_status from public.features where key = 'module.crm') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if p_brand is not null and not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
end $$;

create function app.notify_lead(l public.leads, p_user uuid, p_template text, p_dedupe text) returns void language sql security definer set search_path = '' as $$
  select app.enqueue_email(p_dedupe, p.email, p_template, jsonb_build_object('name', l.name, 'slug', t.slug, 'lead', l.id, 'note', l.follow_up_note))
  from public.profiles p, public.tenants t where p.id = p_user and t.id = l.tenant_id
$$;

-- ---------------------------------------------------------------- customer functions
/* Adds a lead by hand. If the same person already has an open lead, returns that one instead and changes nothing. */
create function public.create_lead(p_tenant uuid, p_brand uuid, p_lead jsonb, p_source text, p_consent text, p_note text, p_assign_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb; l public.leads; v_same uuid; v_all boolean; v_to uuid := coalesce(p_assign_to, auth.uid());
begin
  perform app.require_crm(p_tenant, p_brand, 'leads.edit');
  v := app.clean_lead(p_lead);
  perform app.lock_leads(p_tenant);
  v_all := p_brand = any (app.lead_brands(true));
  v_same := app.same_lead(p_tenant, p_brand, v ->> 'phone_key', v ->> 'email');
  if v_same is not null then
    if not v_all and not exists (select 1 from public.leads where id = v_same and assigned_to = auth.uid()) then raise exception 'LEAD_HELD'; end if;
    return jsonb_build_object('id', v_same, 'existing', true);
  end if;
  if v_to <> auth.uid() then perform app.require_brand(p_tenant, 'leads.manage', p_brand); end if;
  if not app.can_hold_lead(p_tenant, v_to, p_brand) then raise exception 'INVALID_ASSIGNEE'; end if;
  l := app.insert_lead(p_tenant, p_brand, v, p_source, p_consent, v_to, null, '{}');
  perform app.count_leads(p_tenant, 1, 'lead:' || l.id);
  perform app.log_lead(l, 'created', p_note, jsonb_build_object('source', p_source));
  if v_to <> auth.uid() then perform app.notify_lead(l, v_to, 'lead_new', 'lead-new:' || l.id || ':' || v_to); end if;
  perform app.audit(p_tenant, 'lead.created', 'lead', l.id::text, jsonb_build_object('source', p_source));
  return jsonb_build_object('id', l.id, 'existing', false);
end $$;

create function public.update_lead(p_lead uuid, p_version int, p_fields jsonb, p_source text, p_consent text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.edit'); v jsonb := app.clean_lead(p_fields); v_changed text[];
begin
  if l.version is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  select coalesce(array_agg(e.key order by e.key), '{}') into v_changed from jsonb_each_text(v || jsonb_build_object('source', p_source)) e
    where e.key <> 'phone_key' and e.value is distinct from to_jsonb(l) ->> e.key;
  if cardinality(v_changed) = 0 and p_consent = l.consent then return; end if;
  update public.leads set name = v ->> 'name', phone = v ->> 'phone', phone_key = v ->> 'phone_key', email = v ->> 'email', city = v ->> 'city', interest = v ->> 'interest',
    value_minor = (v ->> 'value_minor')::bigint, campaign = v ->> 'campaign', ad_set = v ->> 'ad_set', ad = v ->> 'ad', source = p_source,
    consent = p_consent, consent_at = case when p_consent = l.consent then l.consent_at when p_consent = 'unknown' then null else now() end, version = version + 1 where id = l.id;
  if cardinality(v_changed) > 0 then perform app.log_lead(l, 'edited', '', jsonb_build_object('fields', v_changed)); end if;
  if p_consent <> l.consent then perform app.log_lead(l, 'consent', '', jsonb_build_object('from', l.consent, 'to', p_consent)); end if;
end $$;

create function public.move_lead(p_lead uuid, p_stage uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.edit'); s public.lead_stages; v_from text; v_reason text := trim(coalesce(p_reason, ''));
begin
  select * into s from public.lead_stages where tenant_id = l.tenant_id and id = p_stage;
  if not found then raise exception 'NOT_FOUND'; end if;
  if s.id = l.stage_id then return; end if;
  if s.kind = 'lost' and length(v_reason) < 3 then raise exception 'LOST_REASON_REQUIRED'; end if;
  select name into v_from from public.lead_stages where id = l.stage_id;
  -- A closed lead needs no more chasing.
  update public.leads set stage_id = s.id, stage_changed_at = now(), lost_reason = case when s.kind = 'lost' then left(v_reason, 300) else '' end,
    follow_up_at = case when s.kind = 'open' then follow_up_at end, follow_up_note = case when s.kind = 'open' then follow_up_note else '' end where id = l.id;
  perform app.log_lead(l, 'stage', case when s.kind = 'lost' then v_reason end, jsonb_build_object('from', v_from, 'to', s.name));
  perform app.audit(l.tenant_id, 'lead.moved', 'lead', l.id::text, jsonb_build_object('from', v_from, 'to', s.name));
end $$;

/* p_user null: nobody. */
create function public.assign_lead(p_lead uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.edit'); a bigint;
begin
  if p_user is not distinct from l.assigned_to then return; end if;
  -- Taking a lead nobody has needs no special permission. Anything else does.
  if not (l.assigned_to is null and p_user = auth.uid()) then perform app.require_brand(l.tenant_id, 'leads.manage', l.brand_id); end if;
  if p_user is not null and not app.can_hold_lead(l.tenant_id, p_user, l.brand_id) then raise exception 'INVALID_ASSIGNEE'; end if;
  update public.leads set assigned_to = p_user, reminded_at = null where id = l.id;
  a := app.log_lead(l, 'assigned', '', jsonb_build_object('from', l.assigned_to, 'to', p_user));
  if p_user <> auth.uid() then perform app.notify_lead(l, p_user, 'lead_new', 'lead-new:' || a); end if;
  perform app.audit(l.tenant_id, 'lead.assigned', 'lead', l.id::text, jsonb_build_object('to', p_user));
end $$;

/* Records what happened. A contact can also mark the planned follow-up as done, and plan the next one. */
create function public.log_lead_activity(p_lead uuid, p_kind text, p_body text, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.edit');
begin
  if p_kind is null or p_kind not in ('note','call','whatsapp','email','meeting') then raise exception 'INVALID_LEAD'; end if;
  if p_kind = 'note' and length(trim(coalesce(p_body, ''))) = 0 then raise exception 'NOTE_REQUIRED'; end if;
  if (select count(*) from public.lead_activities where lead_id = l.id) >= 2000 then raise exception 'INVALID_LEAD'; end if;
  perform app.log_lead(l, p_kind, p_body, '{}');
  update public.leads set last_contact_at = case when p_kind = 'note' then last_contact_at else now() end,
    follow_up_at = case when p_done then null else follow_up_at end, follow_up_note = case when p_done then '' else follow_up_note end where id = l.id;
end $$;

create function public.set_lead_follow_up(p_lead uuid, p_at timestamptz, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.edit'); v_note text := left(trim(coalesce(p_note, '')), 300);
begin
  if p_at is not null then
    if (select kind from public.lead_stages where id = l.stage_id) <> 'open' then raise exception 'LEAD_CLOSED'; end if;
    if p_at < now() - interval '5 minutes' or p_at > now() + interval '2 years' then raise exception 'INVALID_FOLLOW_UP'; end if;
  end if;
  update public.leads set follow_up_at = p_at, follow_up_note = case when p_at is null then '' else v_note end, reminded_at = null where id = l.id;
  perform app.log_lead(l, 'follow_up', case when p_at is not null then v_note end, jsonb_build_object('at', p_at));
end $$;

/* Really deletes the person's details, for when they ask. The audit log keeps only the lead's id. */
create function public.delete_lead(p_lead uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.leads := app.open_lead(p_lead, 'leads.manage');
begin
  delete from public.email_outbox where template in ('lead_new','lead_follow_up') and payload ->> 'lead' = l.id::text;
  delete from public.leads where id = l.id;
  perform app.audit(l.tenant_id, 'lead.deleted', 'lead', l.id::text, '{}');
end $$;

/* Adds many leads at once. All or nothing on the allowance, but a bad or repeated row is only skipped. */
create function public.import_leads(p_tenant uuid, p_brand uuid, p_rows jsonb, p_source text, p_consent text, p_share_out boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; l public.leads; v_added int := 0; v_same int := 0; v_bad jsonb := '[]'; v_key text := 'import:' || gen_random_uuid();
begin
  perform app.require_crm(p_tenant, p_brand, 'leads.manage');
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then raise exception 'IMPORT_SIZE'; end if;
  perform app.lock_leads(p_tenant);
  for r in select value, ordinality as n from jsonb_array_elements(p_rows) with ordinality loop
    begin
      v := app.clean_lead(r.value);
    exception when raise_exception then
      v_bad := v_bad || jsonb_build_object('row', r.n, 'reason', sqlerrm); continue;
    end;
    if app.same_lead(p_tenant, p_brand, v ->> 'phone_key', v ->> 'email') is not null then v_same := v_same + 1; continue; end if;
    l := app.insert_lead(p_tenant, p_brand, v, p_source, p_consent, case when p_share_out then app.next_in_rotation(p_tenant, p_brand) end, null, '{}');
    perform app.log_lead(l, 'created', r.value ->> 'note', jsonb_build_object('source', p_source, 'imported', true));
    v_added := v_added + 1;
  end loop;
  if v_added > 0 then perform app.count_leads(p_tenant, v_added, v_key); end if;
  perform app.audit(p_tenant, 'leads.imported', 'brand', p_brand::text, jsonb_build_object('added', v_added, 'already_there', v_same, 'skipped', jsonb_array_length(v_bad)));
  return jsonb_build_object('added', v_added, 'existing', v_same, 'skipped', v_bad);
end $$;

create function public.export_leads(p_tenant uuid, p_brand uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform app.require_brand(p_tenant, 'leads.export', p_brand);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') into v from (
    select l.name, l.phone, l.email, l.city, l.interest, l.value_minor, b.name as brand, s.name as stage, l.lost_reason, p.full_name as assigned_to, l.source, l.campaign, l.ad_set, l.ad,
           l.consent, l.last_contact_at, l.follow_up_at, l.created_at
    from public.leads l join public.brands b on b.id = l.brand_id join public.lead_stages s on s.id = l.stage_id left join public.profiles p on p.id = l.assigned_to
    where l.tenant_id = p_tenant and (p_brand is null or l.brand_id = p_brand)
      and (l.brand_id = any ((select app.lead_brands(true))::uuid[]) or (l.assigned_to = (select auth.uid()) and l.brand_id = any ((select app.lead_brands(false))::uuid[])))
    order by l.created_at desc limit 20000) x;
  perform app.audit(p_tenant, 'leads.exported', 'tenant', p_tenant::text, jsonb_build_object('count', jsonb_array_length(v), 'brand', p_brand));
  return v;
end $$;

/* The whole pipeline in order. Existing stages keep their id, new ones have none, and missing ones are removed if empty. */
create function public.save_lead_stages(p_tenant uuid, p_stages jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v_used text;
begin
  perform app.require_crm(p_tenant, null, 'leads.manage');
  perform app.lock_leads(p_tenant);
  if jsonb_typeof(p_stages) is distinct from 'array' or jsonb_array_length(p_stages) not between 3 and 15
     or exists (select 1 from jsonb_array_elements(p_stages) e where jsonb_typeof(e) <> 'object' or length(trim(coalesce(e ->> 'name', ''))) not between 1 and 40)
     or (select count(distinct lower(trim(e ->> 'name'))) <> count(*) or count(distinct e ->> 'id') <> count(e ->> 'id') from jsonb_array_elements(p_stages) e)
     or exists (select 1 from jsonb_array_elements(p_stages) e where e ->> 'id' is not null and not exists (select 1 from public.lead_stages s where s.tenant_id = p_tenant and s.id::text = e ->> 'id'))
     or exists (select 1 from public.lead_stages s where s.tenant_id = p_tenant and s.kind <> 'open' and not exists (select 1 from jsonb_array_elements(p_stages) e where e ->> 'id' = s.id::text))
  then raise exception 'INVALID_STAGES'; end if;
  select s.name into v_used from public.lead_stages s where s.tenant_id = p_tenant and not exists (select 1 from jsonb_array_elements(p_stages) e where e ->> 'id' = s.id::text)
    and exists (select 1 from public.leads l where l.tenant_id = p_tenant and l.stage_id = s.id) limit 1;
  if found then raise exception 'STAGE_IN_USE:%', v_used; end if;
  delete from public.lead_stages s where s.tenant_id = p_tenant and not exists (select 1 from jsonb_array_elements(p_stages) e where e ->> 'id' = s.id::text);
  update public.lead_stages s set name = trim(e.value ->> 'name'), sort_order = case s.kind when 'open' then e.ordinality when 'won' then 100 else 101 end
    from jsonb_array_elements(p_stages) with ordinality e where s.tenant_id = p_tenant and e.value ->> 'id' = s.id::text;
  insert into public.lead_stages (tenant_id, name, sort_order) select p_tenant, trim(e.value ->> 'name'), e.ordinality from jsonb_array_elements(p_stages) with ordinality e where e.value ->> 'id' is null;
  if not exists (select 1 from public.lead_stages where tenant_id = p_tenant and kind = 'open') then raise exception 'INVALID_STAGES'; end if;
  perform app.audit(p_tenant, 'lead_stages.updated', 'tenant', p_tenant::text, jsonb_build_object('stages', (select jsonb_agg(name order by sort_order) from public.lead_stages where tenant_id = p_tenant)));
end $$;

create function public.set_lead_rotation(p_tenant uuid, p_users uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_crm(p_tenant, null, 'leads.manage');
  perform app.lock_leads(p_tenant);
  if exists (select 1 from unnest(coalesce(p_users, '{}')) u where u is null or not app.user_has_permission(u, p_tenant, 'leads.edit')) then raise exception 'INVALID_ASSIGNEE'; end if;
  delete from public.lead_rotation where tenant_id = p_tenant and user_id <> all (coalesce(p_users, '{}'));
  insert into public.lead_rotation (tenant_id, user_id) select p_tenant, u from unnest(p_users) u on conflict do nothing;
  perform app.audit(p_tenant, 'lead_rotation.updated', 'tenant', p_tenant::text, jsonb_build_object('people', coalesce(cardinality(p_users), 0)));
end $$;

/* p_form null: a new form. The brand of an existing form does not change. */
create function public.save_lead_form(p_tenant uuid, p_form uuid, p_brand uuid, p_title text, p_intro text, p_options text[], p_thanks text, p_assign_to uuid, p_open boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.lead_forms; v_options text[];
begin
  if p_form is not null then
    select * into f from public.lead_forms where id = p_form and tenant_id = p_tenant for update;
    if not found or not app.is_member(p_tenant) then raise exception 'NOT_FOUND'; end if;
  end if;
  perform app.require_crm(p_tenant, coalesce(f.brand_id, p_brand), 'leads.manage');
  if coalesce(f.brand_id, p_brand) is null then raise exception 'NOT_FOUND'; end if;
  if p_assign_to is not null and not app.can_hold_lead(p_tenant, p_assign_to, coalesce(f.brand_id, p_brand)) then raise exception 'INVALID_ASSIGNEE'; end if;
  select coalesce(array_agg(t order by n), '{}') into v_options from (select trim(o) t, min(n) n from unnest(p_options) with ordinality x(o, n) where trim(o) <> '' group by trim(o)) y;
  if exists (select 1 from unnest(v_options) o where length(o) > 200) then raise exception 'INVALID_LEAD_FORM'; end if;
  if p_form is null then
    if (select count(*) from public.lead_forms where tenant_id = p_tenant) >= 100 then raise exception 'INVALID_LEAD_FORM'; end if;
    insert into public.lead_forms (tenant_id, brand_id, title, intro, options, thanks, assigned_to, is_open, created_by)
      values (p_tenant, p_brand, trim(p_title), trim(p_intro), v_options, trim(p_thanks), p_assign_to, p_open, auth.uid()) returning * into f;
  else
    update public.lead_forms set title = trim(p_title), intro = trim(p_intro), options = v_options, thanks = trim(p_thanks), assigned_to = p_assign_to, is_open = p_open where id = f.id;
  end if;
  perform app.audit(p_tenant, case when p_form is null then 'lead_form.created' else 'lead_form.updated' end, 'lead_form', f.id::text, jsonb_build_object('name', trim(p_title), 'open', p_open));
  return f.id;
end $$;

/* Counts only the leads the caller can see: it runs as them. Leads are grouped by when they arrived. */
create function public.lead_report(p_tenant uuid, p_from timestamptz, p_brand uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  with l as materialized (
    select x.source, x.campaign, x.assigned_to, x.value_minor, x.last_contact_at, s.kind, x.stage_id from public.leads x join public.lead_stages s on s.id = x.stage_id
    where x.tenant_id = p_tenant and x.created_at >= p_from and (p_brand is null or x.brand_id = p_brand))
  select jsonb_build_object(
    'total', (select count(*) from l), 'won', (select count(*) from l where kind = 'won'), 'lost', (select count(*) from l where kind = 'lost'),
    'waiting', (select count(*) from l where kind = 'open' and last_contact_at is null),
    'won_value', (select coalesce(sum(value_minor), 0) from l where kind = 'won'), 'open_value', (select coalesce(sum(value_minor), 0) from l where kind = 'open'),
    'stages', (select coalesce(jsonb_object_agg(stage_id, n), '{}') from (select stage_id, count(*) n from l group by 1) a),
    'sources', (select coalesce(jsonb_agg(a order by a.total desc, a.key), '[]') from (select source as key, count(*) total, count(*) filter (where kind = 'won') won, count(*) filter (where kind = 'lost') lost from l group by 1) a),
    'campaigns', (select coalesce(jsonb_agg(a order by a.total desc, a.key), '[]') from (select campaign as key, count(*) total, count(*) filter (where kind = 'won') won, count(*) filter (where kind = 'lost') lost from l where campaign <> '' group by 1 order by 2 desc limit 20) a),
    'people', (select coalesce(jsonb_agg(a order by a.total desc), '[]') from (select assigned_to as key, count(*) total, count(*) filter (where kind = 'won') won, count(*) filter (where kind = 'lost') lost, count(*) filter (where kind = 'open' and last_contact_at is null) waiting from l group by 1) a))
$$;

-- ---------------------------------------------------------------- server functions
/* What a visitor may know about a form. Tells the owner once a month if it had to close because the allowance ran out. */
create function public.get_lead_form(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.lead_forms; t public.tenants; b public.brands; e record; v_open boolean;
begin
  select * into f from public.lead_forms where token = p_token;
  if not found then return null; end if;
  select * into t from public.tenants where id = f.tenant_id; select * into b from public.brands where id = f.brand_id;
  select * into e from app.resolve_entitlements(f.tenant_id) where feature_key = 'leads';
  v_open := f.is_open and b.status = 'active' and coalesce(e.can_consume, false) and (select release_status from public.features where key = 'module.crm') <> 'in_development';
  if f.is_open and e.state = 'limit_reached' then
    perform app.enqueue_email('lead-limit:' || t.id || ':' || extract(epoch from e.period_start)::bigint, p.email, 'lead_limit', jsonb_build_object('company', t.name, 'slug', t.slug))
      from public.tenant_memberships m join public.profiles p on p.id = m.user_id where m.tenant_id = t.id and m.is_owner and m.status = 'active' limit 1;
  end if;
  return jsonb_build_object('open', v_open, 'title', f.title, 'intro', f.intro, 'options', f.options, 'thanks', f.thanks, 'brand', b.name, 'company', t.name,
    'website', b.website, 'color', b.primary_color);
end $$;

/* A visitor's enquiry. A repeat enquiry joins the open lead instead of making another. The answer never says which happened. */
create function public.submit_lead_form(p_token text, p_lead jsonb, p_message text, p_consent text, p_utm jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare f public.lead_forms; l public.leads; v jsonb; v_id uuid; a bigint; v_utm jsonb; v_to uuid;
begin
  if not coalesce((public.get_lead_form(p_token) ->> 'open')::boolean, false) then return false; end if;
  select * into f from public.lead_forms where token = p_token;
  if coalesce(trim(p_consent), '') = '' then raise exception 'CONSENT_REQUIRED'; end if;
  select coalesce(jsonb_object_agg(key, left(value #>> '{}', 120)), '{}') into v_utm from jsonb_each(coalesce(p_utm, '{}')) where key in ('utm_source','utm_medium','utm_campaign','utm_content','utm_term') and value #>> '{}' <> '';
  v := app.clean_lead(p_lead || jsonb_build_object('value_minor', null, 'campaign', coalesce(v_utm ->> 'utm_campaign', ''), 'ad_set', '', 'ad', coalesce(v_utm ->> 'utm_content', '')));
  perform app.lock_leads(f.tenant_id);
  v_id := app.same_lead(f.tenant_id, f.brand_id, v ->> 'phone_key', v ->> 'email');
  if v_id is not null then
    -- Only gaps are filled, and "asked not to be contacted" stays until staff change it: anyone can type someone else's number.
    update public.leads set email = case when email = '' then v ->> 'email' else email end, city = case when city = '' then v ->> 'city' else city end,
      interest = case when interest = '' then v ->> 'interest' else interest end, consent = case when consent = 'declined' then consent else 'granted' end, consent_at = case when consent = 'declined' then consent_at else now() end where id = v_id returning * into l;
    a := app.log_lead(l, 'enquiry', p_message, jsonb_build_object('form', f.title, 'name', v ->> 'name', 'interest', v ->> 'interest', 'utm', v_utm, 'consent', left(p_consent, 500)));
  else
    v_to := case when f.assigned_to is not null and app.can_hold_lead(f.tenant_id, f.assigned_to, f.brand_id) then f.assigned_to else app.next_in_rotation(f.tenant_id, f.brand_id) end;
    l := app.insert_lead(f.tenant_id, f.brand_id, v, 'form', 'granted', v_to, f.id, v_utm);
    perform app.count_leads(f.tenant_id, 1, 'lead:' || l.id);
    a := app.log_lead(l, 'created', p_message, jsonb_build_object('source', 'form', 'form', f.title, 'consent', left(p_consent, 500)));
    perform app.audit(f.tenant_id, 'lead.received', 'lead', l.id::text, jsonb_build_object('form', f.id));
  end if;
  -- Nobody to give it to: tell whoever made the form.
  perform app.notify_lead(l, coalesce(l.assigned_to, f.created_by), 'lead_new', 'lead-new:' || a);
  return true;
end $$;

/* Emails the person holding the lead when a follow-up is due. Run by the scheduler; safe to run twice at once. */
create function public.run_lead_reminders() returns int language plpgsql security definer set search_path = '' as $$
declare l public.leads; n int := 0;
begin
  for l in select x.* from public.leads x join public.tenants t on t.id = x.tenant_id and t.status = 'active'
           where x.reminded_at is null and x.assigned_to is not null and x.follow_up_at <= now() and x.follow_up_at > now() - interval '1 day'
           order by x.follow_up_at limit 500 for update of x skip locked loop
    update public.leads set reminded_at = now() where id = l.id;
    if app.can_hold_lead(l.tenant_id, l.assigned_to, l.brand_id) and app.feature_access(l.tenant_id, 'module.crm') then
      perform app.notify_lead(l, l.assigned_to, 'lead_follow_up', 'lead-due:' || l.id || ':' || l.assigned_to || ':' || extract(epoch from l.follow_up_at)::bigint);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['lead_stages','lead_forms','leads','lead_activities','lead_rotation'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('seed_lead_stages','lead_brands','can_hold_lead','phone_key','clean_lead','log_lead','same_lead','next_in_rotation','insert_lead','count_leads','lock_leads','open_lead','require_crm','notify_lead'))
       or (n.nspname = 'public' and p.proname in ('create_lead','update_lead','move_lead','assign_lead','log_lead_activity','set_lead_follow_up','delete_lead','import_leads','export_leads','save_lead_stages','set_lead_rotation','save_lead_form','lead_report','get_lead_form','submit_lead_form','run_lead_reminders')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function app.lead_brands(boolean) to authenticated;   -- used in policies; only ever answers for auth.uid()
grant execute on function public.create_lead(uuid, uuid, jsonb, text, text, text, uuid), public.update_lead(uuid, int, jsonb, text, text), public.move_lead(uuid, uuid, text),
  public.assign_lead(uuid, uuid), public.log_lead_activity(uuid, text, text, boolean), public.set_lead_follow_up(uuid, timestamptz, text), public.delete_lead(uuid),
  public.import_leads(uuid, uuid, jsonb, text, text, boolean), public.export_leads(uuid, uuid), public.save_lead_stages(uuid, jsonb), public.set_lead_rotation(uuid, uuid[]),
  public.save_lead_form(uuid, uuid, uuid, text, text, text[], text, uuid, boolean), public.lead_report(uuid, timestamptz, uuid) to authenticated;

grant select on public.lead_stages, public.lead_forms, public.leads, public.lead_activities, public.lead_rotation to authenticated;
create policy lead_stages_read on public.lead_stages for select to authenticated using (app.is_member(tenant_id) or app.has_support_access(tenant_id));
create policy lead_forms_read on public.lead_forms for select to authenticated using (app.can(tenant_id, 'leads.manage', brand_id) or app.has_support_access(tenant_id));
create policy leads_read on public.leads for select to authenticated using (
  brand_id = any ((select app.lead_brands(true))::uuid[]) or (assigned_to = (select auth.uid()) and brand_id = any ((select app.lead_brands(false))::uuid[])));
create policy lead_activities_read on public.lead_activities for select to authenticated using (exists (select 1 from public.leads l where l.id = lead_id));
create policy lead_rotation_read on public.lead_rotation for select to authenticated using (app.is_member(tenant_id) or app.has_support_access(tenant_id));

update public.features set release_status = 'beta', description = 'Every enquiry in one pipeline, with an owner and a next step. Add leads by hand, by CSV or from an enquiry form you can share.' where key = 'module.crm';
