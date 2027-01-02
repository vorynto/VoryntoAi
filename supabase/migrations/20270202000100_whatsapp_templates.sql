-- WhatsApp templates: messages Meta approves in advance. They are the only way to write to someone who has been quiet for 24 hours, or who never wrote.
create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  brand_id uuid not null,
  number_id uuid not null,
  title text not null check (length(title) between 1 and 80),
  name text not null unique check (name ~ '^[a-z0-9_]{1,80}$'), -- what Meta knows it by
  category text not null check (category in ('utility','marketing')),
  language text not null check (language in ('en','en_US','en_GB','hi','ta','te','kn','ml','mr','gu','bn')),
  body text not null check (length(body) between 1 and 1024),
  samples text[] not null default '{}', -- an example for each {{1}}, {{2}}…; Meta's reviewers read them
  footer text not null default '' check (length(footer) <= 60),
  -- submitting: our worker has still to pass it on. retired: kept for the chats it was used in.
  status text not null default 'draft' check (status in ('draft','submitting','pending','approved','rejected','paused','disabled','retired')),
  provider_id text unique,
  reason text not null default '',
  check_after timestamptz,
  attempts int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brands (tenant_id, id) on delete cascade,
  foreign key (tenant_id, number_id) references public.whatsapp_numbers (tenant_id, id) on delete cascade
);
create index whatsapp_templates_number_idx on public.whatsapp_templates (tenant_id, number_id, status);
create index whatsapp_templates_brand_idx on public.whatsapp_templates (tenant_id, brand_id);
create index whatsapp_templates_maker_idx on public.whatsapp_templates (created_by);
create index whatsapp_templates_check_idx on public.whatsapp_templates (check_after) where check_after is not null;
create trigger whatsapp_templates_touch before update on public.whatsapp_templates for each row execute function app.touch_updated_at();
create trigger whatsapp_templates_lock_tenant before update on public.whatsapp_templates for each row execute function app.lock_tenant_id();
alter table public.whatsapp_templates enable row level security;
revoke all on public.whatsapp_templates from anon, authenticated;
grant all on public.whatsapp_templates to service_role;
grant select on public.whatsapp_templates to authenticated;
create policy whatsapp_templates_read on public.whatsapp_templates for select to authenticated using (brand_id = any ((select app.chat_brands())::uuid[]));
-- What was sent, as it was then: {"id", "name", "language", "values"}.
alter table public.whatsapp_messages add column template jsonb;

/* How many {{1}}, {{2}}… a text has. Refuses anything Meta would refuse for its shape. */
create function app.template_blanks(p_body text) returns int language plpgsql immutable set search_path = '' as $$
declare n int; v text := trim(coalesce(p_body, ''));
begin
  select count(distinct m[1]) into n from regexp_matches(v, '\{\{([1-9])\}\}', 'g') m;
  if length(v) not between 1 and 1024 then raise exception 'TEMPLATE_BODY'; end if;
  if regexp_replace(v, '\{\{[1-9]\}\}', '', 'g') ~ '[{}]' or n > 5 or exists (select 1 from generate_series(1, n) i where position('{{' || i || '}}' in v) = 0) then raise exception 'TEMPLATE_BLANKS'; end if;
  if v ~ '^\{\{\d\}\}' or v ~ '\{\{\d\}\}[[:punct:][:space:]]*$' or v ~ '\{\{\d\}\}\s*\{\{\d\}\}' then raise exception 'TEMPLATE_BLANK_EDGE'; end if;
  return n;
end $$;
/* The words for the blanks. A line break or a run of spaces makes Meta refuse the message. */
create function app.template_values(p_values text[], p_count int) returns text[] language plpgsql immutable set search_path = '' as $$
declare v text[];
begin
  select coalesce(array_agg(trim(regexp_replace(coalesce(x, ''), '\s+', ' ', 'g')) order by i), '{}') into v from unnest(coalesce(p_values, '{}')) with ordinality u(x, i);
  if cardinality(v) <> p_count or exists (select 1 from unnest(v) x where length(x) not between 1 and 200) then raise exception 'TEMPLATE_VALUES'; end if;
  return v;
end $$;
create function app.template_text(p_body text, p_values text[]) returns text language sql immutable set search_path = '' as $$
  -- All blanks at once, so a customer called "{{2}}" stays what they typed.
  select string_agg(case when part ~ '^\{\{[1-9]\}\}$' then p_values[substr(part, 3, 1)::int] else part end, '' order by i)
  from (select i, part from regexp_split_to_table(regexp_replace(p_body, '(\{\{[1-9]\}\})', E'\x01\\1\x01', 'g'), E'\x01') with ordinality s(part, i)) q
$$;

/* Saves a draft. Once sent for approval the words are fixed; make a copy to change them. */
create function public.save_whatsapp_template(p_number uuid, p_template uuid, p_title text, p_category text, p_language text, p_body text, p_samples text[], p_footer text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n public.whatsapp_numbers; t public.whatsapp_templates; v_body text := trim(regexp_replace(coalesce(p_body, ''), '\r\n?', E'\n', 'g')); v_samples text[]; v_title text := trim(coalesce(p_title, '')); v_footer text := trim(regexp_replace(coalesce(p_footer, ''), '\s+', ' ', 'g')); v uuid;
begin
  select * into n from public.whatsapp_numbers where id = p_number;
  if not found or not app.is_member(n.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_whatsapp_setup(n.tenant_id, n.brand_id);
  if length(v_title) not between 1 and 80 then raise exception 'TEMPLATE_TITLE'; end if;
  if p_category is null or p_category not in ('utility','marketing') or length(v_footer) > 60 or v_footer ~ '[{}]' then raise exception 'INVALID_INPUT'; end if;
  v_samples := app.template_values(p_samples, app.template_blanks(v_body));
  if p_template is null then
    perform pg_advisory_xact_lock(hashtextextended('wa-templates:' || n.id, 0));
    if (select count(*) from public.whatsapp_templates where number_id = n.id and status <> 'retired') >= 100 then raise exception 'TOO_MANY_TEMPLATES'; end if;
    insert into public.whatsapp_templates (tenant_id, brand_id, number_id, title, name, category, language, body, samples, footer, created_by)
      values (n.tenant_id, n.brand_id, n.id, v_title, left(coalesce(nullif(trim(both '_' from regexp_replace(lower(v_title), '[^a-z0-9]+', '_', 'g')), ''), 'message'), 50) || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), p_category, p_language, v_body, v_samples, v_footer, auth.uid()) returning id into v;
    return v;
  end if;
  select * into t from public.whatsapp_templates where id = p_template and number_id = n.id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if t.status <> 'draft' then raise exception 'TEMPLATE_FIXED'; end if;
  update public.whatsapp_templates set title = v_title, category = p_category, language = p_language, body = v_body, samples = v_samples, footer = v_footer, reason = '' where id = t.id;
  return t.id;
end $$;
create function app.open_template(p_template uuid) returns public.whatsapp_templates language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates;
begin
  select * into t from public.whatsapp_templates where id = p_template for update;
  if not found or not app.is_member(t.tenant_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_whatsapp_setup(t.tenant_id, t.brand_id);
  return t;
end $$;
create function public.submit_whatsapp_template(p_template uuid) returns text language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates := app.open_template(p_template); n public.whatsapp_numbers; v text;
begin
  if t.status <> 'draft' then raise exception 'TEMPLATE_FIXED'; end if;
  select * into n from public.whatsapp_numbers where id = t.number_id;
  if n.status = 'off' then raise exception 'NUMBER_OFF'; end if;
  v := case n.kind when 'practice' then 'approved' else 'submitting' end; -- practice: nobody reviews it, and nothing leaves
  update public.whatsapp_templates set status = v, reason = '', attempts = 0, decided_at = case n.kind when 'practice' then now() end, check_after = case n.kind when 'cloud' then now() end where id = t.id;
  perform app.audit(t.tenant_id, 'whatsapp.template_submitted', 'whatsapp_template', t.id::text, jsonb_build_object('title', t.title));
  return v;
end $$;
/* Starts a new draft with the same words. */
create function public.copy_whatsapp_template(p_template uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates := app.open_template(p_template);
begin
  return public.save_whatsapp_template(t.number_id, null, left(t.title, 73) || ' (copy)', t.category, t.language, t.body, t.samples, t.footer);
end $$;
/* A draft goes. Anything Meta has seen is only put away here: it stays in WhatsApp Manager. */
create function public.remove_whatsapp_template(p_template uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates := app.open_template(p_template);
begin
  if t.status = 'submitting' then raise exception 'TEMPLATE_BUSY'; end if;
  if t.status = 'draft' then delete from public.whatsapp_templates where id = t.id; else update public.whatsapp_templates set status = 'retired', check_after = null where id = t.id; end if;
  perform app.audit(t.tenant_id, 'whatsapp.template_removed', 'whatsapp_template', t.id::text, jsonb_build_object('title', t.title));
end $$;

-- ---------------------------------------------------------------- sending one
/* The one way out for templates. To one person at a time, with their agreement, once a day at most. */
create function app.add_template(p_chat uuid, p_template uuid, p_values text[], p_key text, p_consent text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats; n public.whatsapp_numbers; t public.whatsapp_templates; r jsonb; v bigint; v_values text[]; v_body text; v_consent text; v_open boolean;
begin
  select * into c from public.whatsapp_chats where id = p_chat for update;
  select * into n from public.whatsapp_numbers where id = c.number_id;
  select * into t from public.whatsapp_templates where id = p_template and number_id = n.id and status <> 'retired';
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if t.status <> 'approved' then raise exception 'TEMPLATE_NOT_APPROVED'; end if;
  if n.status = 'off' then raise exception 'NUMBER_OFF'; end if;
  if not app.feature_access(c.tenant_id, 'module.whatsapp') then raise exception 'FEATURE_LOCKED:module.whatsapp' using errcode = '42501'; end if;
  if c.opted_out_at is not null then raise exception 'OPTED_OUT'; end if;
  v_consent := coalesce(p_consent, (select consent from public.leads where id = c.lead_id));
  -- Practice customers are made up, so without a lead there is nobody to ask.
  if v_consent = 'declined' or ((t.category = 'marketing' or c.last_in_at is null) and v_consent is distinct from 'granted' and not (n.kind = 'practice' and v_consent is null)) then raise exception 'TEMPLATE_NO_CONSENT'; end if;
  if exists (select 1 from public.whatsapp_messages m where m.chat_id = c.id and m.template is not null and m.status <> 'failed' and m.created_at > now() - interval '24 hours') then raise exception 'TEMPLATE_TOO_SOON'; end if;
  v_values := app.template_values(p_values, app.template_blanks(t.body));
  v_body := app.template_text(t.body, v_values) || case when t.footer <> '' then E'\n\n' || t.footer else '' end;
  if n.kind = 'cloud' then
    v_open := coalesce(c.last_in_at > now() - interval '24 hours', false);
    r := public.reserve_usage(c.tenant_id, 'whatsapp_conversations', 1, 'chat:' || c.id || ':' || case when v_open then extract(epoch from c.window_start)::bigint::text else 'template:' || p_key end, 3600);
    if not (r ->> 'ok')::boolean then
      if r ->> 'reason' = 'limit_reached' then raise exception 'LIMIT_REACHED:whatsapp_conversations'; end if;
      raise exception 'FEATURE_LOCKED:whatsapp_conversations:%', r ->> 'reason' using errcode = '42501';
    end if;
    if r ->> 'status' = 'reserved' then perform public.consume_usage((r ->> 'reservation_id')::uuid, null); end if;
  end if;
  insert into public.whatsapp_messages (tenant_id, chat_id, author, user_id, body, status, client_key, sent_at, template)
    values (c.tenant_id, c.id, 'person', auth.uid(), v_body, case when n.kind = 'practice' then 'delivered' else 'queued' end, p_key, case when n.kind = 'practice' then now() end,
      jsonb_build_object('id', t.id, 'name', t.name, 'language', t.language, 'values', v_values)) returning id into v;
  update public.whatsapp_chats set last_out_at = now(), last_at = now(), last_text = left(v_body, 160), draft = '', waiting = false, status = 'open', assigned_to = coalesce(assigned_to, auth.uid()) where id = c.id;
  return v;
end $$;
create function public.send_chat_template(p_chat uuid, p_template uuid, p_values text[], p_key text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.whatsapp_chats := app.open_chat(p_chat); v bigint;
begin
  if coalesce(p_key, '') = '' then raise exception 'INVALID_INPUT'; end if;
  select id into v from public.whatsapp_messages where chat_id = c.id and client_key = p_key; if found then return v; end if;
  return app.add_template(c.id, p_template, p_values, p_key, null);
end $$;
/* Writes first to a lead who agreed to hear from the company. Returns the chat. */
create function public.send_lead_template(p_lead uuid, p_template uuid, p_values text[], p_key text) returns uuid language plpgsql security definer set search_path = '' as $$
declare l public.leads; n public.whatsapp_numbers; c public.whatsapp_chats; v bigint;
begin
  select * into l from public.leads where id = p_lead;
  if not found or not app.is_member(l.tenant_id) or not app.can_access_brand(l.tenant_id, l.brand_id) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.require_brand(l.tenant_id, 'whatsapp.reply', l.brand_id);
  perform app.require_brand(l.tenant_id, 'leads.view', l.brand_id);
  if coalesce(p_key, '') = '' then raise exception 'INVALID_INPUT'; end if;
  select x.* into n from public.whatsapp_templates t join public.whatsapp_numbers x on x.id = t.number_id where t.id = p_template and t.tenant_id = l.tenant_id and t.brand_id = l.brand_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if coalesce(l.phone_key, '') !~ '^\d{7,15}$' then raise exception 'TEMPLATE_PHONE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(n.id::text || ':chats', 0));
  if n.kind = 'practice' then
    -- Not linked to the lead, so that practising STOP never changes what the real person agreed to.
    select * into c from public.whatsapp_chats where number_id = n.id and contact_id = 'practice-lead-' || l.id for update;
    if not found then insert into public.whatsapp_chats (tenant_id, brand_id, number_id, contact_id, name) values (l.tenant_id, l.brand_id, n.id, 'practice-lead-' || l.id, left(l.name, 120)) returning * into c; end if;
  else
    select * into c from public.whatsapp_chats where number_id = n.id and phone = l.phone_key for update;
    if not found then insert into public.whatsapp_chats (tenant_id, brand_id, number_id, phone, name, lead_id) values (l.tenant_id, l.brand_id, n.id, l.phone_key, left(l.name, 120), l.id) returning * into c;
    elsif c.lead_id is null then update public.whatsapp_chats set lead_id = l.id where id = c.id; end if;
  end if;
  if not exists (select 1 from public.whatsapp_messages where chat_id = c.id and client_key = p_key) then
    v := app.add_template(c.id, p_template, p_values, p_key, l.consent);
    if n.kind = 'cloud' then perform app.log_lead(l, 'whatsapp', (select body from public.whatsapp_messages where id = v), '{"template":true}'); end if;
  end if;
  return c.id;
end $$;

-- ---------------------------------------------------------------- what Meta says
/* Meta's words in ours. Null: news that changes nothing by itself. */
create function app.template_status(p text) returns text language sql immutable set search_path = '' as $$
  select case upper(coalesce(p, '')) when 'APPROVED' then 'approved' when 'REINSTATED' then 'approved' when 'PENDING' then 'pending' when 'IN_APPEAL' then 'pending' when 'REJECTED' then 'rejected'
    when 'PAUSED' then 'paused' when 'DISABLED' then 'disabled' when 'LOCKED' then 'disabled' when 'DELETED' then 'disabled' when 'PENDING_DELETION' then 'disabled' when 'ARCHIVED' then 'disabled' end
$$;
create function app.template_news(t public.whatsapp_templates, p_provider_id text, p_status text, p_category text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare v text := coalesce(app.template_status(p_status), case t.status when 'submitting' then 'pending' else t.status end); v_category text := case when lower(coalesce(p_category, '')) in ('utility','marketing') then lower(p_category) else t.category end;
begin
  if t.status in ('draft','retired') then return; end if;
  update public.whatsapp_templates set status = v, category = v_category, provider_id = coalesce(provider_id, p_provider_id), attempts = 0,
    reason = case when v in ('rejected','paused','disabled') then left(coalesce(nullif(upper(p_reason), 'NONE'), ''), 60) else '' end,
    decided_at = case when v <> t.status and v <> 'pending' then now() else decided_at end,
    check_after = case when v = 'disabled' then null else now() + case v when 'pending' then interval '15 minutes' else interval '1 day' end end where id = t.id;
  if v <> t.status and v in ('approved','rejected','paused','disabled') and t.created_by is not null then
    perform app.notify(t.tenant_id, t.created_by, 'chat', 'template_' || v, 'template:' || t.id || ':' || v || ':' || extract(epoch from now())::bigint, jsonb_build_object('title', t.title, 'template', t.id), null, null);
  end if;
end $$;
/* From Meta's webhook. False when we don't know the template. */
create function public.whatsapp_template_news(p_waba text, p_provider_id text, p_name text, p_status text, p_category text, p_reason text) returns boolean language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates;
begin
  select x.* into t from public.whatsapp_templates x join public.whatsapp_numbers n on n.id = x.number_id where n.waba_id = p_waba and (x.provider_id = p_provider_id or (x.provider_id is null and x.name = p_name)) for update of x;
  if not found then return false; end if;
  perform app.template_news(t, p_provider_id, p_status, p_category, p_reason);
  return true;
end $$;
/* One template to pass on, or to ask about. Asking is safe to repeat, and so is passing on: Meta refuses a name it already has. */
create function public.claim_whatsapp_template() returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates;
begin
  select * into t from public.whatsapp_templates where check_after <= now() and status in ('submitting','pending','approved','paused','rejected') order by check_after for update skip locked limit 1;
  if not found then return null; end if;
  update public.whatsapp_templates set check_after = now() + interval '5 minutes', attempts = attempts + 1 where id = t.id;
  return jsonb_build_object('id', t.id, 'waba', (select waba_id from public.whatsapp_numbers where id = t.number_id), 'do', case when t.status = 'submitting' then 'create' else 'look' end, 'provider_id', t.provider_id, 'name', t.name, 'category', t.category, 'language', t.language, 'body', t.body, 'samples', t.samples, 'footer', t.footer);
end $$;
/* p_outcome: known (with Meta's status), refused (back to a draft, with the reason), later (try again). */
create function public.finish_whatsapp_template(p_template uuid, p_outcome text, p_provider_id text, p_status text, p_category text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.whatsapp_templates;
begin
  select * into t from public.whatsapp_templates where id = p_template for update;
  if not found or t.status in ('draft','retired') then return; end if;
  if p_outcome = 'known' then perform app.template_news(t, p_provider_id, p_status, p_category, p_reason);
  elsif t.status = 'submitting' and (p_outcome = 'refused' or t.attempts >= 8) then
    update public.whatsapp_templates set status = 'draft', check_after = null, reason = left(coalesce(p_reason, 'unknown'), 60) where id = t.id;
    if t.created_by is not null then perform app.notify(t.tenant_id, t.created_by, 'chat', 'template_refused', 'template:' || t.id || ':refused:' || extract(epoch from now())::bigint, jsonb_build_object('title', t.title, 'template', t.id), null, null); end if;
  else update public.whatsapp_templates set check_after = now() + make_interval(mins => least(60, 2 ^ least(t.attempts, 6))::int), reason = case when t.status = 'submitting' then left(coalesce(p_reason, ''), 60) else reason end where id = t.id;
  end if;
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
-- A template may go out after 24 hours, but never after STOP, and only while it is still approved.
select pg_temp.swap('public.claim_whatsapp_message()', array[
  ['exit when c.last_in_at > now() - interval ''24 hours'' and (c.opted_out_at is null or (m.author = ''person'' and c.last_in_at > c.opted_out_at))',
   'exit when case when m.template is not null then c.opted_out_at is null and exists (select 1 from public.whatsapp_templates t where t.id = (m.template ->> ''id'')::uuid and t.status = ''approved'')
      else c.last_in_at > now() - interval ''24 hours'' and (c.opted_out_at is null or (m.author = ''person'' and c.last_in_at > c.opted_out_at)) end'],
  ['''body'', m.body,', '''body'', m.body, ''template'', m.template,']]);
drop function pg_temp.swap(text, text[]);

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'app' and p.proname in ('template_blanks','template_values','template_text','open_template','add_template','template_status','template_news'))
       or (n.nspname = 'public' and p.proname in ('save_whatsapp_template','submit_whatsapp_template','copy_whatsapp_template','remove_whatsapp_template','send_chat_template','send_lead_template','whatsapp_template_news','claim_whatsapp_template','finish_whatsapp_template')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.nspname = 'public' and f.proname not in ('whatsapp_template_news','claim_whatsapp_template','finish_whatsapp_template') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('whatsapp-templates', 'guides', 'Write first on WhatsApp with templates', 'Messages WhatsApp approves in advance, for people who haven’t written in the last 24 hours.', 5, 'WhatsApp lets a business answer freely for 24 hours after a customer writes. After that, or to write first, you need a template: a message WhatsApp has approved.

1. Open AI WhatsApp Chatbot, then Templates, and choose New template.
2. Write the message. Put {{1}}, {{2}} where a name, a date or a price goes, and give an example for each.
3. Choose Send for approval. In practice it is approved at once. With a real number, WhatsApp decides, often within a day.
4. Open a chat or a lead, pick the template, fill in the blanks and send it.

## Update or offer?

- Update: about something the customer already did, such as an order, a booking or a payment.
- Offer: anything that promotes or sells. It always has a STOP button. WhatsApp can move an update to offers.

## Who can get one

- Offers, and any first message, go only to people who agreed to hear from you. This is marked on their lead.
- Nobody gets more than one template in 24 hours.
- Nothing is sent to someone who wrote STOP.

WhatsApp charges for templates, separately from your plan.', true)
on conflict (slug) do nothing;
