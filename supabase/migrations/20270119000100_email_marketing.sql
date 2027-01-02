-- Email marketing. People are added only with a stated consent, and "stop" outlives everything: contact lists, imports and deletions.
-- A separate email service sends these, never the one that carries sign-in and billing mail.

create table public.email_senders (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid primary key,
  from_name text not null check (length(from_name) between 1 and 80 and from_name !~ '[\r\n<>"]'),
  reply_to text not null check (length(reply_to) <= 254 and reply_to ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$'),
  address text not null check (length(address) between 10 and 300), -- printed under every email
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create table public.email_contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  email text not null check (length(email) <= 254 and email = lower(email) and email ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$'),
  name text not null default '' check (length(name) <= 120),
  groups text[] not null default '{}' check (cardinality(groups) <= 20),
  status text not null default 'subscribed' check (status in ('subscribed','unsubscribed','bounced')),
  consent_source text not null check (consent_source in ('typed','import','lead')),
  consent_note text not null check (length(consent_note) between 3 and 300), -- how they agreed, in the company's words
  consent_by uuid references public.profiles (id) on delete set null,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, brand_id, email),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index email_contacts_groups_idx on public.email_contacts using gin (groups);
create trigger email_contacts_lock_tenant before update on public.email_contacts for each row execute function app.lock_tenant_id();
-- Nobody here is written to again. Kept when the contact is deleted, so a later import can't bring them back.
create table public.email_blocks (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  email text not null,
  reason text not null check (reason in ('unsubscribed','bounced','declined','asked')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, brand_id, email),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  subject text not null default '' check (length(subject) <= 150 and subject !~ '[\r\n]'),
  preview text not null default '' check (length(preview) <= 200 and preview !~ '[\r\n]'),
  content jsonb not null,
  asset_ids uuid[] not null default '{}',
  audience text not null default '' check (length(audience) <= 60), -- one group, or empty for everyone who agreed
  brief jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft','writing','in_review','changes_requested','approved','scheduled','sending','paused','sent','cancelled')),
  revision uuid not null default gen_random_uuid(), -- changes with every edit, so what is approved is what was seen
  made_with text not null default '',
  failure text,
  send_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  reservation_id uuid,
  idempotency_key text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, idempotency_key),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade
);
create index emails_recent_idx on public.emails (tenant_id, created_at desc);
create index emails_active_idx on public.emails (send_at) where status in ('scheduled','sending','paused');
create index emails_assets_idx on public.emails using gin (asset_ids);
create trigger emails_touch before update on public.emails for each row execute function app.touch_updated_at();
create trigger emails_lock_tenant before update on public.emails for each row execute function app.lock_tenant_id();
create table public.email_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  email_id uuid not null,
  contact_id uuid references public.email_contacts (id) on delete set null,
  recipient text not null,
  name text not null default '',
  is_test boolean not null default false,
  token uuid not null default gen_random_uuid() unique, -- the unsubscribe address. Known to the recipient only
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','bounced','skipped')),
  attempts int not null default 0,
  send_after timestamptz not null default now(),
  error text,
  sent_at timestamptz,
  clicked_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, email_id) references public.emails (tenant_id, id) on delete cascade
);
create unique index email_messages_once_idx on public.email_messages (email_id, recipient) where not is_test;
create index email_messages_due_idx on public.email_messages (send_after) where status in ('queued','sending');
create index email_messages_email_idx on public.email_messages (email_id, status);
create trigger email_messages_lock_tenant before update on public.email_messages for each row execute function app.lock_tenant_id();

alter table public.ai_jobs drop constraint ai_jobs_kind_check, add constraint ai_jobs_kind_check check (kind in ('poster.generate','post.write','post.plan','site.check','command.plan','whatsapp.reply','ads.write','email.write','video.write','video.render','call.turn','help.answer','document.read'));
alter table public.approvals drop constraint approvals_entity_type_check, add constraint approvals_entity_type_check check (entity_type in ('design','post','meta_ad','google_ad','video','email'));

-- ---------------------------------------------------------------- helpers
create function app.require_email(p_tenant uuid, p_brand uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_brand(p_tenant, 'email.manage', p_brand);
  if (select release_status from public.features where key = 'module.email') = 'in_development' then raise exception 'MODULE_NOT_RELEASED'; end if;
  if not exists (select 1 from public.brands where tenant_id = p_tenant and id = p_brand and status = 'active') then raise exception 'BRAND_NOT_ACTIVE'; end if;
end $$;
create function app.open_email(p_email uuid) returns public.emails language plpgsql security definer set search_path = '' as $$
declare e public.emails;
begin
  select * into e from public.emails where id = p_email for update;
  if not found or not app.is_member(e.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_email(e.tenant_id, e.brand_id);
  return e;
end $$;
create function app.email_assets(p_content jsonb) returns uuid[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct (b ->> 'image')::uuid), '{}') from jsonb_array_elements(p_content -> 'blocks') b where b ->> 'type' = 'image' and b ->> 'image' ~ '^[0-9a-f-]{36}$'
$$;
/* Blocks: heading, text, offer, button, image, divider. With p_ready, everything needed to send must be there. */
create function app.check_email(p_content jsonb, p_ready boolean) returns void language plpgsql immutable set search_path = '' as $$
declare b jsonb; v_text text; v_type text;
begin
  if jsonb_typeof(p_content) is distinct from 'object' or jsonb_typeof(p_content -> 'blocks') is distinct from 'array' or jsonb_array_length(p_content -> 'blocks') not between 1 and 30 or octet_length(p_content::text) > 40000 then raise exception 'INVALID_CAMPAIGN'; end if;
  for b in select * from jsonb_array_elements(p_content -> 'blocks') loop
    v_type := b ->> 'type'; v_text := trim(coalesce(b ->> 'text', ''));
    if v_type is null or v_type not in ('heading','text','offer','button','image','divider') then raise exception 'INVALID_CAMPAIGN'; end if;
    if length(v_text) > (case v_type when 'text' then 4000 when 'button' then 40 else 200 end) then raise exception 'INVALID_CAMPAIGN'; end if;
    if length(b ->> 'link') > 500 or coalesce(b ->> 'link', '') !~* '^(https?://[^\s<>"]{3,})?$' then raise exception 'INVALID_EMAIL_LINK'; end if;
    if coalesce(b ->> 'image', '') !~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$' then raise exception 'INVALID_CAMPAIGN'; end if;
    if p_ready and v_type = 'button' and (v_text = '' or coalesce(b ->> 'link', '') = '') then raise exception 'EMAIL_BUTTON_EMPTY'; end if;
    if p_ready and v_type = 'image' and coalesce(b ->> 'image', '') = '' then raise exception 'EMAIL_IMAGE_EMPTY'; end if;
  end loop;
  if p_ready and not exists (select 1 from jsonb_array_elements(p_content -> 'blocks') x where x ->> 'type' = 'text' and length(trim(coalesce(x ->> 'text', ''))) >= 5) then raise exception 'EMAIL_TEXT_EMPTY'; end if;
end $$;
create function app.email_ready(p_email public.emails) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if length(trim(p_email.subject)) < 3 then raise exception 'EMAIL_SUBJECT_EMPTY'; end if;
  perform app.check_email(p_email.content, true);
  if not exists (select 1 from public.email_senders where brand_id = p_email.brand_id) then raise exception 'EMAIL_SENDER_MISSING'; end if;
end $$;
create function app.withdraw_email_approval(p_email uuid) returns void language sql security definer set search_path = '' as $$
  update public.approvals set status = 'withdrawn', decided_at = now() where entity_type = 'email' and entity_id = p_email and status = 'pending'
$$;
create function app.stop_emails(p_tenant uuid, p_brand uuid, p_email text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_blocks (tenant_id, brand_id, email, reason) values (p_tenant, p_brand, lower(trim(p_email)), p_reason) on conflict do nothing;
  update public.email_contacts set status = case when p_reason = 'bounced' then 'bounced' else 'unsubscribed' end where tenant_id = p_tenant and brand_id = p_brand and email = lower(trim(p_email)) and status = 'subscribed';
end $$;
/* A lead who says no to being contacted gets no marketing email either. */
create function app.lead_declined() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.consent = 'declined' and new.email <> '' then perform app.stop_emails(new.tenant_id, new.brand_id, new.email, 'declined'); end if;
  return null;
end $$;
create trigger leads_declined after insert or update of consent, email on public.leads for each row execute function app.lead_declined();
create function public.email_sending_ready() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ai_workers where 'email' = any (configured_providers) and last_seen_at > now() - interval '10 minutes')
$$;

-- ---------------------------------------------------------------- people
create function public.save_email_sender(p_tenant uuid, p_brand uuid, p_from_name text, p_reply_to text, p_address text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_email(p_tenant, p_brand);
  if length(trim(coalesce(p_from_name, ''))) not between 1 and 80 or p_from_name ~ '[\r\n<>"]' or length(trim(coalesce(p_address, ''))) not between 10 and 300 then raise exception 'INVALID_EMAIL_SENDER'; end if;
  if length(coalesce(p_reply_to, '')) > 254 or trim(coalesce(p_reply_to, '')) !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$' then raise exception 'INVALID_EMAIL_ADDRESS'; end if;
  insert into public.email_senders (tenant_id, brand_id, from_name, reply_to, address) values (p_tenant, p_brand, trim(p_from_name), lower(trim(p_reply_to)), trim(p_address))
    on conflict (brand_id) do update set from_name = excluded.from_name, reply_to = excluded.reply_to, address = excluded.address, updated_at = now();
  perform app.audit(p_tenant, 'email_sender.saved', 'brand', p_brand::text, '{}');
end $$;
/* p_agreed is the company's statement that these people said yes. p_note says how. Someone who asked to stop is never added back here. */
create function public.add_email_contacts(p_tenant uuid, p_brand uuid, p_rows jsonb, p_group text, p_source text, p_note text, p_agreed boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_email text; v_group text[] := case when trim(coalesce(p_group, '')) = '' then '{}' else array[left(trim(p_group), 60)] end; v_added int := 0; v_same int := 0; v_stopped int := 0; v_bad jsonb := '[]';
begin
  perform app.require_email(p_tenant, p_brand);
  if p_agreed is not true or length(trim(coalesce(p_note, ''))) not between 3 and 300 then raise exception 'EMAIL_CONSENT_REQUIRED'; end if;
  if p_source is null or p_source not in ('typed','import') then raise exception 'INVALID_CAMPAIGN'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then raise exception 'IMPORT_SIZE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':email_contacts', 0));
  if (select count(*) from public.email_contacts where tenant_id = p_tenant) + jsonb_array_length(p_rows) > 100000 then raise exception 'TOO_MANY_CONTACTS'; end if;
  for r in select value, ordinality n from jsonb_array_elements(p_rows) with ordinality loop
    v_email := lower(trim(coalesce(r.value ->> 'email', '')));
    if length(v_email) > 254 or v_email !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$' then v_bad := v_bad || to_jsonb(r.n); continue; end if;
    if exists (select 1 from public.email_blocks where tenant_id = p_tenant and brand_id = p_brand and email = v_email) then v_stopped := v_stopped + 1; continue; end if;
    update public.email_contacts set groups = case when v_group <@ groups or cardinality(groups) >= 20 then groups else groups || v_group end, name = case when name = '' then left(trim(coalesce(r.value ->> 'name', '')), 120) else name end
      where tenant_id = p_tenant and brand_id = p_brand and email = v_email;
    if found then v_same := v_same + 1; continue; end if;
    insert into public.email_contacts (tenant_id, brand_id, email, name, groups, consent_source, consent_note, consent_by) values (p_tenant, p_brand, v_email, left(trim(coalesce(r.value ->> 'name', '')), 120), v_group, p_source, trim(p_note), auth.uid());
    v_added := v_added + 1;
  end loop;
  perform app.audit(p_tenant, 'email_contacts.added', 'brand', p_brand::text, jsonb_build_object('added', v_added, 'already_there', v_same, 'asked_to_stop', v_stopped, 'skipped', jsonb_array_length(v_bad)));
  return jsonb_build_object('added', v_added, 'existing', v_same, 'stopped', v_stopped, 'skipped', v_bad);
end $$;
/* Only leads whose consent is on record. */
create function public.add_leads_to_emails(p_tenant uuid, p_brand uuid, p_group text) returns int language plpgsql security definer set search_path = '' as $$
declare v int; v_group text[] := case when trim(coalesce(p_group, '')) = '' then '{}' else array[left(trim(p_group), 60)] end;
begin
  perform app.require_email(p_tenant, p_brand); perform app.require_brand(p_tenant, 'leads.export', p_brand);
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':email_contacts', 0));
  if (select count(*) from public.email_contacts where tenant_id = p_tenant) >= 100000 then raise exception 'TOO_MANY_CONTACTS'; end if;
  insert into public.email_contacts (tenant_id, brand_id, email, name, groups, consent_source, consent_note, consent_by, consent_at)
    select distinct on (lower(l.email)) p_tenant, p_brand, lower(l.email), l.name, v_group, 'lead', 'Agreed to be contacted, as recorded on the lead', auth.uid(), coalesce(l.consent_at, l.created_at)
      from public.leads l where l.tenant_id = p_tenant and l.brand_id = p_brand and l.consent = 'granted' and lower(l.email) ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$'
        and not exists (select 1 from public.email_blocks b where b.tenant_id = p_tenant and b.brand_id = p_brand and b.email = lower(l.email)) order by lower(l.email), l.created_at desc limit 20000
    on conflict (tenant_id, brand_id, email) do nothing;
  get diagnostics v = row_count;
  perform app.audit(p_tenant, 'email_contacts.added', 'brand', p_brand::text, jsonb_build_object('added', v, 'from', 'leads'));
  return v;
end $$;
create function public.change_email_contact(p_contact uuid, p_action text, p_group text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.email_contacts; g text := left(trim(coalesce(p_group, '')), 60);
begin
  select * into c from public.email_contacts where id = p_contact for update;
  if not found or not app.is_member(c.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_email(c.tenant_id, c.brand_id);
  if p_action = 'stop' then perform app.stop_emails(c.tenant_id, c.brand_id, c.email, 'asked');
  elsif p_action = 'delete' then delete from public.email_contacts where id = c.id;
  elsif p_action = 'group' and g <> '' then
    if not (g = any (c.groups)) and cardinality(c.groups) >= 20 then raise exception 'INVALID_CAMPAIGN'; end if;
    update public.email_contacts set groups = case when g = any (groups) then array_remove(groups, g) else groups || g end where id = c.id;
  else raise exception 'INVALID_CAMPAIGN'; end if;
  perform app.audit(c.tenant_id, 'email_contact.' || p_action, 'email_contact', c.id::text, '{}');
end $$;
/* Group names with how many people in each can be written to. An empty name is everyone. */
create function public.email_groups(p_tenant uuid, p_brand uuid) returns table (name text, people bigint) language sql stable set search_path = '' as $$
  select '', count(*) from public.email_contacts where tenant_id = p_tenant and brand_id = p_brand and status = 'subscribed'
  union all (select g, count(*) filter (where status = 'subscribed') from public.email_contacts, unnest(groups) g where tenant_id = p_tenant and brand_id = p_brand group by g order by g limit 200)
$$;

-- ---------------------------------------------------------------- writing
create function public.save_email(p_tenant uuid, p_email uuid, p_expected uuid, p_brand uuid, p_name text, p_subject text, p_preview text, p_content jsonb, p_audience text, p_brief jsonb, p_write boolean, p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.emails; v uuid; v_job uuid := gen_random_uuid(); v_assets uuid[]; r jsonb; v_audience text := trim(coalesce(p_audience, ''));
begin
  perform app.require_email(p_tenant, p_brand);
  if length(trim(coalesce(p_name, ''))) not between 1 and 120 or length(trim(coalesce(p_subject, ''))) > 150 or length(trim(coalesce(p_preview, ''))) > 200 or coalesce(p_subject, '') ~ '[\r\n]' or coalesce(p_preview, '') ~ '[\r\n]'
     or jsonb_typeof(p_brief) is distinct from 'object' or octet_length(p_brief::text) > 8000 or length(v_audience) > 60 then raise exception 'INVALID_CAMPAIGN'; end if;
  perform app.check_email(p_content, false);
  v_assets := app.email_assets(p_content);
  if (select count(*) from public.brand_assets where id = any (v_assets) and tenant_id = p_tenant and brand_id = p_brand and kind in ('photo','logo') and status = 'ready') <> cardinality(v_assets) then raise exception 'INVALID_ASSET'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text || ':ai_jobs', 0));
  if p_email is null then
    select * into e from public.emails where tenant_id = p_tenant and idempotency_key = p_idempotency_key;
    if found then return jsonb_build_object('id', e.id, 'revision', e.revision); end if;
    if (select count(*) from public.emails where tenant_id = p_tenant) >= 2000 then raise exception 'INVALID_CAMPAIGN'; end if;
    insert into public.emails (tenant_id, brand_id, name, subject, preview, content, asset_ids, audience, brief, idempotency_key, created_by)
      values (p_tenant, p_brand, trim(p_name), trim(coalesce(p_subject, '')), trim(coalesce(p_preview, '')), p_content, v_assets, v_audience, p_brief, p_idempotency_key, auth.uid()) returning * into e;
  else
    e := app.open_email(p_email);
    if e.tenant_id <> p_tenant or e.brand_id <> p_brand then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if e.status not in ('draft','in_review','changes_requested','approved') then raise exception 'EMAIL_CLOSED'; end if;
    if e.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
    perform app.withdraw_email_approval(e.id);
    update public.emails set name = trim(p_name), subject = trim(coalesce(p_subject, '')), preview = trim(coalesce(p_preview, '')), content = p_content, asset_ids = v_assets, audience = v_audience, brief = p_brief,
      status = 'draft', revision = gen_random_uuid(), failure = null where id = e.id returning * into e;
  end if;
  if p_write then
    if length(trim(coalesce(p_brief ->> 'about', ''))) not between 5 and 1000 then raise exception 'INVALID_POST_BRIEF'; end if;
    if (select count(*) from public.ai_jobs where tenant_id = p_tenant and status in ('queued','running')) >= 5 then raise exception 'TOO_MANY_JOBS'; end if;
    r := public.reserve_usage(p_tenant, 'ai_credits', 1, 'job:' || v_job, 86400);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:ai_credits'; end if;
      raise exception 'FEATURE_LOCKED:ai_credits:%', r ->> 'reason' using errcode = '42501';
    end if;
    insert into public.ai_jobs (id, tenant_id, brand_id, kind, entity_id, input, reservation_id, idempotency_key, created_by)
      values (v_job, p_tenant, p_brand, 'email.write', e.id, jsonb_build_object('brief', p_brief), (r ->> 'reservation_id')::uuid, v_job::text, auth.uid());
    update public.emails set status = 'writing' where id = e.id;
  end if;
  perform app.audit(p_tenant, case when p_email is null then 'email.created' else 'email.changed' end, 'email', e.id::text, jsonb_build_object('name', e.name));
  return jsonb_build_object('id', e.id, 'revision', e.revision);
end $$;
create function public.complete_email_job(p_job uuid, p_token uuid, p_email jsonb, p_made_with text) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  select * into j from public.ai_jobs where id = p_job for update;
  if not found or j.kind <> 'email.write' or j.status <> 'running' or j.lock_token is distinct from p_token then return false; end if;
  if p_made_with <> 'rules' then
    perform app.check_email(p_email -> 'content', false);
    update public.emails set subject = left(p_email ->> 'subject', 150), preview = left(p_email ->> 'preview', 200), content = p_email -> 'content', asset_ids = app.email_assets(p_email -> 'content'), made_with = p_made_with, revision = gen_random_uuid() where id = j.entity_id and status = 'writing';
  end if;
  update public.emails set status = 'draft' where id = j.entity_id and status = 'writing'; -- without a model, the person's own words stay as they are
  perform public.consume_usage(j.reservation_id, case when p_made_with = 'rules' then 0 end);
  perform app.finish_job(j.id, 'succeeded', null);
  return true;
end $$;
create function public.request_email_approval(p_email uuid, p_expected uuid, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email);
begin
  if e.status not in ('draft','changes_requested') then raise exception 'EMAIL_CLOSED'; end if;
  if e.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  perform app.email_ready(e);
  insert into public.approvals (tenant_id, brand_id, entity_type, entity_id, version_id, title, note, requested_by) values (e.tenant_id, e.brand_id, 'email', e.id, e.revision, e.name, left(trim(coalesce(p_note, '')), 1000), auth.uid());
  update public.emails set status = 'in_review' where id = e.id;
  perform app.audit(e.tenant_id, 'email.approval_requested', 'email', e.id::text, jsonb_build_object('name', e.name));
end $$;
/* A copy of the email to the person asking, and to nobody else. */
create function public.send_test_email(p_email uuid, p_expected uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email); v_to text; v_name text;
begin
  if e.status = 'writing' then raise exception 'EMAIL_CLOSED'; end if;
  if e.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  perform app.email_ready(e);
  if not public.email_sending_ready() then raise exception 'EMAIL_NOT_CONNECTED'; end if;
  if (select count(*) from public.email_messages where tenant_id = e.tenant_id and is_test and created_at > now() - interval '1 day') >= 20 then raise exception 'TOO_MANY_TESTS'; end if;
  select email, full_name into v_to, v_name from public.profiles where id = auth.uid();
  insert into public.email_messages (tenant_id, email_id, recipient, name, is_test) values (e.tenant_id, e.id, lower(v_to), coalesce(v_name, ''), true);
end $$;

-- ---------------------------------------------------------------- sending
create function public.schedule_email(p_email uuid, p_expected uuid, p_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email); v_people bigint; f record;
begin
  if e.status <> 'approved' then raise exception 'EMAIL_NOT_APPROVED'; end if;
  if e.revision is distinct from p_expected then raise exception 'EDIT_CONFLICT'; end if;
  if p_at is not null and (p_at < now() - interval '1 minute' or p_at > now() + interval '90 days') then raise exception 'INVALID_POST_TIME'; end if;
  perform app.email_ready(e);
  if not public.email_sending_ready() then raise exception 'EMAIL_NOT_CONNECTED'; end if;
  select count(*) into v_people from public.email_contacts where tenant_id = e.tenant_id and brand_id = e.brand_id and status = 'subscribed' and (e.audience = '' or e.audience = any (groups));
  if v_people = 0 then raise exception 'EMAIL_NO_PEOPLE'; end if;
  -- Said now, while someone is looking. It is counted again when sending starts.
  select * into f from app.resolve_entitlements(e.tenant_id) x where x.feature_key = 'email_sends';
  if f is null or not f.has_access then raise exception 'FEATURE_LOCKED:email_sends:%', coalesce(f.state, 'not_in_plan') using errcode = '42501'; end if;
  if not f.is_unlimited and v_people > f.remaining then raise exception 'LIMIT_REACHED:email_sends'; end if;
  update public.emails set status = 'scheduled', send_at = coalesce(p_at, now()), failure = null where id = e.id;
  perform app.audit(e.tenant_id, 'email.scheduled', 'email', e.id::text, jsonb_build_object('name', e.name, 'at', coalesce(p_at, now()), 'people', v_people));
end $$;
create function app.finish_email(p_email uuid, p_status text, p_failure text) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails;
begin
  select * into e from public.emails where id = p_email for update;
  if e.status not in ('scheduled','sending','paused') then return; end if;
  update public.email_messages set status = 'skipped', error = p_status where email_id = e.id and status = 'queued' and not is_test;
  if e.reservation_id is not null then perform public.consume_usage(e.reservation_id, (select count(*) from public.email_messages where email_id = e.id and not is_test and (status in ('sent','sending') or error = 'unsure'))); end if;
  update public.emails set status = p_status, failure = p_failure, finished_at = now() where id = e.id;
end $$;
create function public.control_email(p_email uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare e public.emails := app.open_email(p_email);
begin
  if p_action = 'pause' and e.status = 'sending' then update public.emails set status = 'paused', failure = null where id = e.id;
  elsif p_action = 'pause' and e.status = 'scheduled' then update public.emails set status = 'approved', send_at = null where id = e.id;
  elsif p_action = 'resume' and e.status = 'paused' then
    if not public.email_sending_ready() then raise exception 'EMAIL_NOT_CONNECTED'; end if;
    update public.emails set status = case when started_at is null then 'scheduled' else 'sending' end, failure = null where id = e.id;
  elsif p_action = 'cancel' and e.status in ('scheduled','sending','paused') then perform app.finish_email(e.id, 'cancelled', null);
  elsif p_action = 'delete' and e.started_at is null and e.status in ('draft','in_review','changes_requested','approved','cancelled') then
    perform app.withdraw_email_approval(e.id); delete from public.emails where id = e.id;
  else raise exception 'EMAIL_CLOSED'; end if;
  perform app.audit(e.tenant_id, 'email.' || p_action, 'email', e.id::text, jsonb_build_object('name', e.name));
end $$;
/* Writes down who gets it. Runs once for each email, when its time comes. */
create function app.start_email(p_email public.emails) returns void language plpgsql security definer set search_path = '' as $$
declare n int; r jsonb;
begin
  if not app.feature_access(p_email.tenant_id, 'module.email') then update public.emails set status = 'paused', failure = 'subscription_inactive' where id = p_email.id; return; end if;
  insert into public.email_messages (tenant_id, email_id, contact_id, recipient, name, send_after)
    select c.tenant_id, p_email.id, c.id, c.email, c.name, now() + make_interval(secs => 0.1 * row_number() over (order by c.created_at, c.id)) -- spread out, so companies take turns
      from public.email_contacts c where c.tenant_id = p_email.tenant_id and c.brand_id = p_email.brand_id and c.status = 'subscribed' and (p_email.audience = '' or p_email.audience = any (c.groups))
        and not exists (select 1 from public.email_blocks b where b.tenant_id = c.tenant_id and b.brand_id = c.brand_id and b.email = c.email);
  get diagnostics n = row_count;
  if n = 0 then update public.emails set status = 'paused', failure = 'EMAIL_NO_PEOPLE' where id = p_email.id; return; end if;
  r := public.reserve_usage(p_email.tenant_id, 'email_sends', n, 'email:' || p_email.id || ':' || gen_random_uuid(), 691200);
  if not (r ->> 'ok')::boolean then
    delete from public.email_messages where email_id = p_email.id and not is_test;
    update public.emails set status = 'paused', failure = 'LIMIT_REACHED:email_sends' where id = p_email.id; return;
  end if;
  update public.emails set status = 'sending', started_at = now(), reservation_id = (r ->> 'reservation_id')::uuid, failure = null where id = p_email.id;
end $$;
create function public.claim_email_message() returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; e public.emails; s public.email_senders; r record;
begin
  -- Mail can't be asked "did this one go out?". One whose worker died is marked, never sent twice.
  update public.email_messages set status = 'failed', error = 'unsure' where status = 'sending' and send_after < now() - interval '5 minutes';
  for r in select id from public.emails where status in ('sending','paused') and started_at < now() - interval '7 days' for update skip locked loop perform app.finish_email(r.id, 'cancelled', 'too_old'); end loop;
  for e in select * from public.emails where status = 'scheduled' and send_at <= now() order by send_at for update skip locked limit 5 loop perform app.start_email(e); end loop;
  for r in select x.id from public.emails x where x.status = 'sending' and not exists (select 1 from public.email_messages y where y.email_id = x.id and y.status in ('queued','sending') and not y.is_test) for update skip locked loop perform app.finish_email(r.id, 'sent', null); end loop;
  loop
    select x.* into m from public.email_messages x join public.emails y on y.id = x.email_id where x.status = 'queued' and x.send_after <= now() and (x.is_test or y.status = 'sending') order by x.is_test desc, x.send_after for update of x skip locked limit 1;
    if not found then return null; end if;
    select * into e from public.emails where id = m.email_id; select * into s from public.email_senders where brand_id = e.brand_id;
    if not app.feature_access(e.tenant_id, 'module.email') then
      if m.is_test then update public.email_messages set status = 'skipped', error = 'subscription_inactive' where id = m.id; else update public.emails set status = 'paused', failure = 'subscription_inactive' where id = e.id; end if; continue;
    end if;
    -- Asked again for every message: someone may have said stop since sending began.
    exit when m.is_test or (m.contact_id is not null and not exists (select 1 from public.email_blocks b where b.tenant_id = m.tenant_id and b.brand_id = e.brand_id and b.email = m.recipient));
    update public.email_messages set status = 'skipped', error = 'asked_to_stop' where id = m.id;
  end loop;
  update public.email_messages set status = 'sending', attempts = attempts + 1, send_after = now() where id = m.id;
  return jsonb_build_object('id', m.id, 'to', m.recipient, 'name', m.name, 'token', m.token, 'test', m.is_test, 'email', e.id, 'subject', e.subject, 'preview', e.preview, 'content', e.content,
    'from_name', s.from_name, 'reply_to', s.reply_to, 'address', s.address, 'brand', (select jsonb_build_object('name', b.name, 'color', b.primary_color) from public.brands b where b.id = e.brand_id),
    'logo', (select a.id from public.brand_assets a where a.tenant_id = e.tenant_id and a.brand_id = e.brand_id and a.kind = 'logo' and a.status = 'ready' order by a.created_at desc limit 1));
end $$;
/* p_outcome: sent, retry, bounced (the address can't receive mail) or failed. */
create function public.finish_email_message(p_message uuid, p_outcome text, p_error text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; e public.emails; v_done int; v_bad int;
begin
  select * into m from public.email_messages where id = p_message and status = 'sending' for update;
  if not found then return; end if;
  if p_outcome = 'sent' then update public.email_messages set status = 'sent', sent_at = now(), error = null where id = m.id; return; end if;
  if p_outcome = 'retry' and m.attempts < 5 then update public.email_messages set status = 'queued', error = left(p_error, 200), send_after = now() + make_interval(secs => 30 * (4 ^ m.attempts)::int) where id = m.id; return; end if;
  update public.email_messages set status = case when p_outcome = 'bounced' then 'bounced' else 'failed' end, error = left(coalesce(p_error, 'unknown'), 200) where id = m.id;
  if m.is_test then return; end if;
  select * into e from public.emails where id = m.email_id for update;
  if p_outcome = 'bounced' then perform app.stop_emails(m.tenant_id, e.brand_id, m.recipient, 'bounced'); end if;
  -- A list full of dead addresses harms everyone who sends from here, so it stops by itself.
  select count(*) filter (where status in ('sent','bounced','failed')), count(*) filter (where status in ('bounced','failed')) into v_done, v_bad from public.email_messages where email_id = e.id and not is_test;
  if e.status = 'sending' and v_bad >= 10 and v_bad * 10 > v_done then update public.emails set status = 'paused', failure = 'too_many_bounces' where id = e.id; end if;
end $$;

-- ---------------------------------------------------------------- what the recipient can do, without an account
create function public.email_recipient(p_token uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('brand', b.name, 'color', b.primary_color, 'email', regexp_replace(m.recipient, '^(.).*(@.*)$', '\1•••\2'), 'test', m.is_test, 'stopped', exists (select 1 from public.email_blocks x where x.tenant_id = m.tenant_id and x.brand_id = e.brand_id and x.email = m.recipient))
    from public.email_messages m join public.emails e on e.id = m.email_id join public.brands b on b.id = e.brand_id where m.token = p_token
$$;
create function public.set_email_choice(p_token uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; v_brand uuid;
begin
  select * into m from public.email_messages where token = p_token for update;
  if not found or m.is_test or p_on is null then return; end if;
  select brand_id into v_brand from public.emails where id = m.email_id;
  if p_on then
    -- Only the person's own "stop" is undone. An address that bounced, or a no recorded elsewhere, stays.
    delete from public.email_blocks where tenant_id = m.tenant_id and brand_id = v_brand and email = m.recipient and reason = 'unsubscribed';
    if found then update public.email_contacts set status = 'subscribed' where tenant_id = m.tenant_id and brand_id = v_brand and email = m.recipient and status = 'unsubscribed'; update public.email_messages set unsubscribed_at = null where id = m.id; end if;
  else
    perform app.stop_emails(m.tenant_id, v_brand, m.recipient, 'unsubscribed');
    update public.email_messages set unsubscribed_at = coalesce(unsubscribed_at, now()) where id = m.id;
  end if;
end $$;
create function public.follow_email_link(p_token uuid, p_block int) returns text language plpgsql security definer set search_path = '' as $$
declare m public.email_messages; v text;
begin
  select * into m from public.email_messages where token = p_token; if not found then return null; end if;
  select nullif(content -> 'blocks' -> p_block ->> 'link', '') into v from public.emails where id = m.email_id;
  if v is not null and not m.is_test and m.clicked_at is null then update public.email_messages set clicked_at = now() where id = m.id; end if;
  return v;
end $$;
/* Pictures in an email that has been sent to someone, and the brand's logo. */
create function public.email_picture(p_email uuid, p_asset uuid) returns text language sql stable security definer set search_path = '' as $$
  select a.storage_path from public.emails e join public.brand_assets a on a.id = p_asset and a.tenant_id = e.tenant_id and a.brand_id = e.brand_id and a.status = 'ready' and a.kind in ('photo','logo')
    where e.id = p_email and (a.kind = 'logo' or a.id = any (e.asset_ids)) and exists (select 1 from public.email_messages m where m.email_id = e.id)
$$;
/* Totals for each email. Uses the reader's own access. */
create function public.email_totals(p_tenant uuid, p_emails uuid[]) returns table (email_id uuid, people bigint, sent bigint, waiting bigint, bounced bigint, failed bigint, skipped bigint, clicked bigint, stopped bigint) language sql stable set search_path = '' as $$
  select m.email_id, count(*), count(*) filter (where status = 'sent'), count(*) filter (where status in ('queued','sending')), count(*) filter (where status = 'bounced'), count(*) filter (where status = 'failed'), count(*) filter (where status = 'skipped'), count(clicked_at), count(unsubscribed_at)
    from public.email_messages m where m.tenant_id = p_tenant and m.email_id = any (p_emails) and not m.is_test group by m.email_id
$$;

-- ---------------------------------------------------------------- shared functions that learn about emails
do $do$ declare e record; d text; begin
  for e in select * from (values
    (1, 'app.finish_job(uuid,text,text)', $a$    elsif j.kind = 'whatsapp.reply' then$a$, $b$    elsif j.kind = 'email.write' then
      update public.emails set failure = p_error, status = 'draft' where id = j.entity_id and status = 'writing';
    elsif j.kind = 'whatsapp.reply' then$b$),
    (2, 'public.claim_ai_job(text,integer)', $a$case j.kind when 'post.write' then 'module.social'$a$, $b$case j.kind when 'email.write' then 'module.email' when 'post.write' then 'module.social'$b$),
    (3, 'public.decide_approval(uuid,boolean,text)', $a$  elsif a.entity_type = 'video' then perform 1 from public.videos where id = a.entity_id for update;$a$, $b$  elsif a.entity_type = 'video' then perform 1 from public.videos where id = a.entity_id for update;
  elsif a.entity_type = 'email' then perform 1 from public.emails where id = a.entity_id for update;$b$),
    (4, 'public.decide_approval(uuid,boolean,text)', $a$  elsif a.entity_type = 'video' then
    update$a$, $b$  elsif a.entity_type = 'email' then
    update public.emails set status = case when p_approve then 'approved' else 'changes_requested' end where id = a.entity_id;
  elsif a.entity_type = 'video' then
    update$b$),
    (5, 'app.protect_used_asset()', $a$or exists (select 1 from public.videos where asset_ids @> array[old.id])$a$, $b$or exists (select 1 from public.videos where asset_ids @> array[old.id])
       or exists (select 1 from public.emails where asset_ids @> array[old.id])$b$),
    (6, 'public.search_workspace(uuid,text)', $a$  return query (select 'poster'::text$a$, $b$  return query (select 'email'::text, t.id, t.name, t.subject from public.emails t
    where t.tenant_id = p_tenant and concat_ws(' ', t.name, t.subject) ilike all (w) order by t.updated_at desc limit 6);
  return query (select 'poster'::text$b$)
  ) v(n, f, was, now_is) order by n loop
    d := replace(pg_get_functiondef(e.f::regprocedure), chr(13), ''); -- some were pasted in by hand, with Windows line endings
    if (length(d) - length(replace(d, e.was, ''))) / length(e.was) <> 1 then raise exception 'edit % does not fit', e.n; end if;
    execute replace(d, e.was, e.now_is);
  end loop;
end $do$;

-- ---------------------------------------------------------------- access
do $$ declare t text; f record; begin
  foreach t in array array['email_senders','email_contacts','email_blocks','emails','email_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'email_messages' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('require_email','open_email','email_assets','check_email','email_ready','withdraw_email_approval','stop_emails','lead_declined','finish_email','start_email'))
       or (n.nspname = 'public' and p.proname in ('email_sending_ready','save_email_sender','add_email_contacts','add_leads_to_emails','change_email_contact','email_groups','save_email','complete_email_job','request_email_approval','send_test_email','schedule_email','control_email','claim_email_message','finish_email_message','email_recipient','set_email_choice','follow_email_link','email_picture','email_totals')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname not in ('complete_email_job','claim_email_message','finish_email_message','email_recipient','set_email_choice','follow_email_link','email_picture') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
-- Everything but the token: whoever holds it can unsubscribe that person.
grant select (id, tenant_id, email_id, contact_id, recipient, name, is_test, status, attempts, error, sent_at, clicked_at, unsubscribed_at, created_at) on public.email_messages to authenticated;
create policy email_senders_read on public.email_senders for select to authenticated using (app.can(tenant_id, 'email.manage', brand_id) or app.can(tenant_id, 'approvals.decide', brand_id) or app.has_support_access(tenant_id));
create policy email_contacts_read on public.email_contacts for select to authenticated using (app.can(tenant_id, 'email.manage', brand_id) or app.has_support_access(tenant_id));
create policy email_blocks_read on public.email_blocks for select to authenticated using (app.can(tenant_id, 'email.manage', brand_id) or app.has_support_access(tenant_id));
create policy emails_read on public.emails for select to authenticated using (app.can(tenant_id, 'email.manage', brand_id) or app.can(tenant_id, 'approvals.decide', brand_id) or app.has_support_access(tenant_id));
create policy email_messages_read on public.email_messages for select to authenticated using (app.has_support_access(tenant_id) or exists (select 1 from public.emails e where e.id = email_id and app.can(e.tenant_id, 'email.manage', e.brand_id)));
drop policy approvals_read on public.approvals;
create policy approvals_read on public.approvals for select to authenticated using (app.can(tenant_id, case entity_type when 'post' then 'social.view' when 'meta_ad' then 'meta_ads.view' when 'google_ad' then 'google_ads.view' when 'email' then 'email.manage' else 'creative.view' end, brand_id)
  or (entity_type = 'email' and app.can(tenant_id, 'approvals.decide', brand_id)) or app.has_support_access(tenant_id));

-- ---------------------------------------------------------------- what customers are told
update public.features set release_status = 'beta', description = 'Write emails, keep a list of people who agreed to get them, and approve before anything goes out. Sending starts once an email service is connected.' where key = 'module.email';
update public.features set release_status = 'in_development' where key = 'email_sends'; -- until an email service has been run for real
insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values ('send-an-email-campaign', 'guides', 'Write an email to your customers', 'Add people who agreed, write the email, get it approved and choose when it goes.', $a$Open Email Marketing from the menu.

## Add people who agreed

Choose People. You can type addresses, upload a CSV file, or add leads who agreed to be contacted. Each time, say how these people agreed. Never add a bought list.

Anyone who asks to stop is never written to again, even if you import them later.

## Fill in who it’s from

Choose Sender details. Add the name people will see, the address their replies go to, and your postal address. The postal address is printed under every email.

## Write and approve

Choose New email. Say what it’s about, then change the blocks until the preview looks right. Write {name} where you want the person’s name.

Send it for approval. Any change after that needs approval again.

## Send

Pick a group and a time. You can pause or stop an email while it’s going out. The results show how many were sent, couldn’t be delivered, pressed a link or unsubscribed.

Sending works only after our team has connected an email service. Until then you can write, collect people and get approval.$a$, true, 60) on conflict (slug) do nothing;
