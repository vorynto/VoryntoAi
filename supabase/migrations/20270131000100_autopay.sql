-- Automatic renewals. A customer approves them once, hears the amount and the date before every charge, and can stop them at any time.
-- The database decides what is charged and when. The website only carries each request to the payment gateway.
create table public.autopay_mandates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,   -- whose card or UPI it is
  provider text not null,
  status text not null default 'pending' check (status in ('pending','active','stopped')),
  limit_minor bigint not null check (limit_minor > 0),      -- never charge more than this at once
  currency text not null,
  billing jsonb not null,
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  label text check (length(label) <= 80),                   -- "Card ending 1234"
  customer_ref text, token_ref text,
  approval_order_id text, approval_payment_id text,
  approval_returned boolean not null default false,         -- the one rupee went back
  cleared boolean not null default false,                   -- the gateway forgot the card or UPI as well
  stop_reason text check (stop_reason in ('asked','bank','person_left','ended','replaced')),
  created_at timestamptz not null default now(),
  approved_at timestamptz, stopped_at timestamptz,
  unique (tenant_id, id), unique (provider, approval_order_id)
);
create unique index autopay_mandates_one_idx on public.autopay_mandates (tenant_id) where status = 'active';
create index autopay_mandates_tenant_idx on public.autopay_mandates (tenant_id, created_at desc);
create index autopay_mandates_user_idx on public.autopay_mandates (user_id);
create index autopay_mandates_token_idx on public.autopay_mandates (provider, token_ref);

create table public.autopay_charges (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  mandate_id uuid not null,
  order_id uuid unique references public.orders (id) on delete restrict,
  period_end timestamptz not null,                          -- the end this renewal moves forward
  amount_minor bigint not null, currency text not null,
  charge_after timestamptz not null,
  status text not null default 'planned' check (status in ('planned','sent','paid','failed','cancelled','skipped')),
  failure text check (length(failure) <= 300),
  created_at timestamptz not null default now(),
  sent_at timestamptz, done_at timestamptz,
  foreign key (tenant_id, mandate_id) references public.autopay_mandates (tenant_id, id) on delete restrict
);
create unique index autopay_charges_open_idx on public.autopay_charges (tenant_id) where status in ('planned','sent');
create index autopay_charges_tenant_idx on public.autopay_charges (tenant_id, created_at desc);
create index autopay_charges_mandate_idx on public.autopay_charges (tenant_id, mandate_id, period_end);
create trigger autopay_mandates_lock_tenant before update on public.autopay_mandates for each row execute function app.lock_tenant_id();
create trigger autopay_charges_lock_tenant before update on public.autopay_charges for each row execute function app.lock_tenant_id();

alter table public.autopay_mandates enable row level security;
alter table public.autopay_charges enable row level security;
revoke all on public.autopay_mandates, public.autopay_charges from anon, authenticated;
grant all on public.autopay_mandates, public.autopay_charges to service_role;
-- The gateway's own references stay on the server.
grant select (id, tenant_id, user_id, provider, status, limit_minor, currency, label, stop_reason, created_at, approved_at, stopped_at) on public.autopay_mandates to authenticated;
grant select on public.autopay_charges to authenticated;
create policy autopay_mandates_read on public.autopay_mandates for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('finance.view')));
create policy autopay_charges_read on public.autopay_charges for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('finance.view')));

-- ---------------------------------------------------------------- small changes to what was there
create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
create function app.autopay_on(p_tenant uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autopay_mandates where tenant_id = p_tenant and status = 'active') $$;
-- A renewal is priced days ahead so the customer can be told. Only the functions below switch this on, for their own transaction.
select pg_temp.swap('app.quote(uuid,text,uuid,text,uuid,integer,text,text,text,text)', array[
  ['if s.current_period_end > now() + interval ''30 days'' then', 'if s.current_period_end > now() + interval ''30 days'' and coalesce(current_setting(''app.autopay'', true), '''') <> ''on'' then'],
  ['if s.scheduled_plan_version_id is not null and s.current_period_end > now() then', 'if s.scheduled_plan_version_id is not null and s.current_period_end > now() and coalesce(current_setting(''app.autopay'', true), '''') <> ''on'' then']]);
select pg_temp.swap('public.run_subscription_lifecycle()', array[
  ['      perform app.email_owners(r.tenant_id, ''past_due:''', '      if not app.autopay_on(r.tenant_id) then perform app.email_owners(r.tenant_id, ''past_due:'''],
  ['''payment_due'');', '''payment_due''); end if;'],
  ['elsif r.status = ''active'' and r.amount_minor > 0 then', 'elsif r.status = ''active'' and r.amount_minor > 0 and not app.autopay_on(r.tenant_id) then'],
  ['status in (''created'',''failed'') and created_at < now() - interval ''2 days'';', 'status in (''created'',''failed'') and created_at < now() - interval ''2 days'' and not exists (select 1 from public.autopay_charges c where c.order_id = orders.id and c.status in (''planned'',''sent''));']]);
-- Paying by hand always makes its own order, never the one waiting for an automatic charge.
select pg_temp.swap('public.create_order(uuid,uuid,text,text,uuid,text,uuid,integer,text,text,jsonb,jsonb)', array[
  ['    order by created_at desc limit 1;', '    and not exists (select 1 from public.autopay_charges c where c.order_id = orders.id)
    order by created_at desc limit 1;']]);
drop function pg_temp.swap(text, text[]);

create function app.renewal_quote(p_tenant uuid, p_billing jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb;
begin
  perform set_config('app.autopay', 'on', true);
  q := app.quote(p_tenant, 'renewal', null, null, null, 1, null, 'INR', p_billing ->> 'country', p_billing ->> 'state');
  perform set_config('app.autopay', '', true);
  return q;
end $$;

create function app.stop_mandate(p_mandate uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.autopay_mandates;
begin
  select * into m from public.autopay_mandates where id = p_mandate for update;
  if m.status = 'stopped' then return; end if;
  update public.autopay_mandates set status = 'stopped', stop_reason = p_reason, stopped_at = now(), cleared = (token_ref is null) where id = m.id;
  update public.autopay_charges set status = 'cancelled', done_at = now() where mandate_id = m.id and status = 'planned';
  if m.status = 'active' then
    insert into public.subscription_events (tenant_id, subscription_id, event, metadata) select m.tenant_id, id, 'autopay.stopped', jsonb_build_object('reason', p_reason) from public.subscriptions where tenant_id = m.tenant_id;
    perform app.audit(m.tenant_id, 'autopay.stopped', 'autopay', m.id::text, jsonb_build_object('reason', p_reason), case when p_reason = 'asked' then 'user' else 'system' end);
    perform app.email_owners(m.tenant_id, 'autopay-stopped:' || m.id, 'autopay_stopped', jsonb_build_object('reason', p_reason));
  end if;
end $$;
create function app.fail_autopay(p_charge uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.autopay_charges; v_tries int;
begin
  update public.autopay_charges set status = 'failed', failure = left(coalesce(p_reason, ''), 300), done_at = now() where id = p_charge and status in ('planned','sent') returning * into c;
  if not found then return; end if;
  select count(*) into v_tries from public.autopay_charges where mandate_id = c.mandate_id and period_end = c.period_end and status = 'failed';
  perform app.email_owners(c.tenant_id, 'autopay-failed:' || c.id, 'autopay_failed', jsonb_build_object('total_minor', c.amount_minor, 'currency', c.currency, 'again', v_tries < 3));
  perform app.audit(c.tenant_id, 'autopay.failed', 'order', c.order_id::text, jsonb_build_object('reason', c.failure), 'system');
end $$;
/* Keeps a charge in step with its order, however the news about the payment arrives. */
create function app.autopay_order_moved() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_charge uuid;
begin
  if new.status = 'paid' then update public.autopay_charges set status = 'paid', done_at = now(), failure = null where order_id = new.id and status <> 'paid';
  elsif new.status = 'failed' then select id into v_charge from public.autopay_charges where order_id = new.id and status = 'sent'; if found then perform app.fail_autopay(v_charge, (select failure_reason from public.payments where order_id = new.id and status = 'failed' order by created_at desc limit 1)); end if;
  end if;
  return null;
end $$;
create trigger orders_autopay after update of status on public.orders for each row when (new.kind = 'renewal' and new.status is distinct from old.status) execute function app.autopay_order_moved();
/* While money is on its way for a renewal, the same renewal can't be bought by hand as well. */
create function app.autopay_one_at_a_time() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.autopay_charges where tenant_id = new.tenant_id and status = 'sent') then raise exception 'AUTOPAY_RUNNING'; end if;
  return new;
end $$;
create trigger orders_autopay_guard before insert on public.orders for each row when (new.kind = 'renewal') execute function app.autopay_one_at_a_time();

-- ---------------------------------------------------------------- turning it on
/* What a customer is asked to approve: twice today's renewal, so a price or plan change doesn't break it, and never above the bank limit. */
create function app.autopay_terms(p_tenant uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions; b jsonb; v_total bigint; v_cap bigint := coalesce(app.setting('billing','autopay_max_minor')::bigint, 1500000);
begin
  select * into s from public.subscriptions where tenant_id = p_tenant;
  if not found or s.status not in ('active','past_due','grace_period') or s.amount_minor = 0 or s.cancel_at_period_end then raise exception 'AUTOPAY_NOT_NOW'; end if;
  select billing_details into b from public.orders where (tenant_id = p_tenant) and status = 'fulfilled' and billing_details ->> 'state' is not null order by fulfilled_at desc limit 1;
  if b is null then raise exception 'AUTOPAY_PAY_FIRST'; end if;
  v_total := (app.renewal_quote(p_tenant, b) ->> 'total_minor')::bigint;
  if v_total > v_cap then raise exception 'AUTOPAY_TOO_MUCH'; end if;
  return jsonb_build_object('total_minor', v_total, 'limit_minor', least(v_cap, (ceil(v_total * 2 / 10000.0) * 10000)::bigint), 'currency', s.currency, 'renews_at', s.current_period_end, 'billing', b);
end $$;
create function public.autopay_offer(p_tenant uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'billing.manage');
  return app.autopay_terms(p_tenant) - 'billing';
end $$;
create function public.begin_autopay(p_user uuid, p_tenant uuid, p_provider text, p_phone text) returns public.autopay_mandates language plpgsql security definer set search_path = '' as $$
declare t jsonb; m public.autopay_mandates; v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if p_tenant is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform app.assert_can_buy(p_user, p_tenant);
  if v_phone !~ '^\+?[0-9]{10,15}$' then raise exception 'AUTOPAY_PHONE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('autopay:' || p_tenant, 0));
  if app.autopay_on(p_tenant) then raise exception 'AUTOPAY_ALREADY_ON'; end if;
  t := app.autopay_terms(p_tenant);
  select * into m from public.autopay_mandates where tenant_id = p_tenant and user_id = p_user and provider = p_provider and status = 'pending' and phone = v_phone
    and limit_minor = (t ->> 'limit_minor')::bigint and billing = t -> 'billing' and created_at > now() - interval '30 minutes' order by created_at desc limit 1;
  if found then return m; end if;
  insert into public.autopay_mandates (tenant_id, user_id, provider, limit_minor, currency, billing, phone)
    values (p_tenant, p_user, p_provider, (t ->> 'limit_minor')::bigint, t ->> 'currency', t -> 'billing', v_phone) returning * into m;
  return m;
end $$;
create function public.attach_autopay_order(p_mandate uuid, p_customer text, p_order text) returns text language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  update public.autopay_mandates set customer_ref = p_customer, approval_order_id = p_order where id = p_mandate and approval_order_id is null;
  select approval_order_id into v from public.autopay_mandates where id = p_mandate;
  return v;
end $$;
/* The gateway says the customer approved. The one rupee it took is sent back. */
create function public.record_autopay_approval(p_provider text, p_provider_order_id text, p_payment text, p_amount bigint, p_token text, p_label text) returns text language plpgsql security definer set search_path = '' as $$
declare m public.autopay_mandates;
begin
  select * into m from public.autopay_mandates where provider = p_provider and approval_order_id = p_provider_order_id for update;
  if not found then return 'unknown_order'; end if;
  if m.approval_payment_id is not null then return 'already_recorded'; end if;
  perform pg_advisory_xact_lock(hashtextextended('autopay:' || m.tenant_id, 0));
  update public.autopay_mandates set approval_payment_id = p_payment, token_ref = p_token, label = left(p_label, 80) where id = m.id;
  if p_amount <> 100 or p_token is null or m.status <> 'pending' or app.autopay_on(m.tenant_id) or not app.user_has_permission(m.user_id, m.tenant_id, 'billing.manage') then
    update public.autopay_mandates set status = 'stopped', stop_reason = coalesce(stop_reason, 'replaced'), stopped_at = coalesce(stopped_at, now()), cleared = (p_token is null) where id = m.id;
    return 'not_usable';
  end if;
  update public.autopay_mandates set status = 'active', approved_at = now() where id = m.id;
  insert into public.subscription_events (tenant_id, subscription_id, event, metadata) select m.tenant_id, id, 'autopay.started', jsonb_build_object('limit_minor', m.limit_minor) from public.subscriptions where tenant_id = m.tenant_id;
  perform app.audit(m.tenant_id, 'autopay.started', 'autopay', m.id::text, jsonb_build_object('limit_minor', m.limit_minor), 'user', m.user_id);
  perform app.email_owners(m.tenant_id, 'autopay-on:' || m.id, 'autopay_on', jsonb_build_object('limit_minor', m.limit_minor, 'currency', m.currency, 'label', left(p_label, 80)));
  return 'recorded';
end $$;
create function public.stop_autopay(p_tenant uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.require(p_tenant, 'billing.manage');
  select id into v from public.autopay_mandates where tenant_id = p_tenant and status = 'active';
  if found then perform app.stop_mandate(v, 'asked'); end if;
end $$;
/* The customer's bank or UPI app cancelled it. */
create function public.end_autopay_token(p_provider text, p_token text) returns text language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.autopay_mandates where provider = p_provider and token_ref = p_token and status = 'active';
  if not found then return 'unknown'; end if;
  perform app.stop_mandate(v, 'bank');
  update public.autopay_mandates set cleared = true where id = v;
  return 'recorded';
end $$;

-- ---------------------------------------------------------------- charging
/* Plans what is due and lists what the website must carry to the gateway. Safe to run as often as you like. */
create function public.run_autopay(p_provider text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; q jsonb; o uuid; c uuid; v_at timestamptz;
begin
  for r in select m.*, s.status sub, s.amount_minor price, s.cancel_at_period_end leaving, s.current_period_end ends, s.scheduled_plan_version_id next_plan, t.status tenant_status
           from public.autopay_mandates m join public.subscriptions s on s.tenant_id = m.tenant_id join public.tenants t on t.id = m.tenant_id
           where m.status = 'active' and m.provider = p_provider for update of m skip locked loop
    if r.sub in ('cancelled','expired','suspended') then perform app.stop_mandate(r.id, 'ended'); continue; end if;
    if not app.user_has_permission(r.user_id, r.tenant_id, 'billing.manage') then perform app.stop_mandate(r.id, 'person_left'); continue; end if;
    continue when r.leaving or r.price = 0 or r.tenant_status <> 'active' or r.sub not in ('active','past_due','grace_period') or r.ends > now() + interval '3 days';
    continue when exists (select 1 from public.autopay_charges x where x.tenant_id = r.tenant_id and (x.status in ('planned','sent') or (x.mandate_id = r.id and x.period_end = r.ends and x.status in ('paid','skipped'))))
      or (select count(*) from public.autopay_charges x where x.mandate_id = r.id and x.period_end = r.ends and x.status = 'failed') >= 3;
    q := app.renewal_quote(r.tenant_id, r.billing);
    continue when (q ->> 'total_minor')::bigint <= 0;
    -- People hear at least a day before. A plan change starts when the paid period ends, so that one waits for the end.
    v_at := greatest(r.ends - case when r.next_plan is null then interval '6 hours' else interval '0' end, now() + interval '25 hours');
    if (q ->> 'total_minor')::bigint > r.limit_minor then
      insert into public.autopay_charges (tenant_id, mandate_id, period_end, amount_minor, currency, charge_after, status, done_at) values (r.tenant_id, r.id, r.ends, (q ->> 'total_minor')::bigint, q ->> 'currency', v_at, 'skipped', now()) returning id into c;
      perform app.email_owners(r.tenant_id, 'autopay-limit:' || c, 'autopay_limit', jsonb_build_object('total_minor', q -> 'total_minor', 'limit_minor', r.limit_minor, 'currency', q ->> 'currency', 'ends_at', r.ends));
      continue;
    end if;
    insert into public.orders (user_id, tenant_id, kind, plan_version_id, billing_interval, currency, plan_amount_minor, subtotal_minor, discount_minor, tax_minor, total_minor, tax_breakdown, lines, billing_details, provider)
      values (r.user_id, r.tenant_id, 'renewal', (q ->> 'plan_version_id')::uuid, q ->> 'billing_interval', q ->> 'currency', (q ->> 'plan_amount_minor')::bigint, (q ->> 'subtotal_minor')::bigint, 0,
        (q ->> 'tax_minor')::bigint, (q ->> 'total_minor')::bigint, q -> 'tax_breakdown', q -> 'lines', r.billing, r.provider) returning id into o;
    insert into public.autopay_charges (tenant_id, mandate_id, order_id, period_end, amount_minor, currency, charge_after)
      values (r.tenant_id, r.id, o, r.ends, (q ->> 'total_minor')::bigint, q ->> 'currency', v_at) returning id into c;
    perform app.email_owners(r.tenant_id, 'autopay-soon:' || c, 'autopay_soon', jsonb_build_object('total_minor', q -> 'total_minor', 'currency', q ->> 'currency', 'at', v_at, 'label', r.label));
    perform app.audit(r.tenant_id, 'autopay.planned', 'order', o::text, jsonb_build_object('total_minor', q -> 'total_minor', 'charge_after', v_at), 'system');
  end loop;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('do', case when c.status = 'sent' then 'check' when o.provider_order_id is null then 'announce' else 'collect' end, 'charge', c.id, 'order', c.order_id, 'provider_order', o.provider_order_id,
      'amount', c.amount_minor, 'currency', c.currency, 'after', greatest(c.charge_after, now() + interval '25 hours'), 'customer', m.customer_ref, 'token', m.token_ref, 'phone', m.phone, 'email', p.email) x
      from public.autopay_charges c join public.autopay_mandates m on m.id = c.mandate_id join public.orders o on o.id = c.order_id join public.profiles p on p.id = m.user_id
      where m.provider = p_provider and ((c.status = 'planned' and (o.provider_order_id is null or c.charge_after <= now())) or (c.status = 'sent' and c.sent_at < now() - interval '20 minutes'))
    union all select jsonb_build_object('do', 'return', 'mandate', id, 'payment', approval_payment_id, 'amount', 100, 'currency', currency) from public.autopay_mandates where provider = p_provider and approval_payment_id is not null and not approval_returned
    union all select jsonb_build_object('do', 'clear', 'mandate', id, 'customer', customer_ref, 'token', token_ref) from public.autopay_mandates where provider = p_provider and status = 'stopped' and not cleared
      and not exists (select 1 from public.autopay_charges c where c.mandate_id = autopay_mandates.id and c.status = 'sent')
    limit 200) y), '[]');
end $$;
/* The gateway knows about this charge and when it comes. Its own notice needs a full day too. */
create function public.autopay_announced(p_charge uuid, p_provider_order_id text, p_after timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.attach_provider_order(order_id, p_provider_order_id) from public.autopay_charges where id = p_charge and status = 'planned';
  update public.autopay_charges set charge_after = greatest(charge_after, p_after) where id = p_charge and status = 'planned';
end $$;
/* The last look before money moves. Says no, and drops the charge, if anything it was based on has changed. Each charge is handed out once. */
create function public.claim_autopay(p_charge uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare c public.autopay_charges; m public.autopay_mandates; s public.subscriptions; o public.orders; v_same boolean := false;
begin
  select * into m from public.autopay_mandates where id = (select mandate_id from public.autopay_charges where id = p_charge) for update;
  select * into c from public.autopay_charges where id = p_charge for update;
  if not found or c.status <> 'planned' or c.charge_after > now() then return false; end if;
  select * into s from public.subscriptions where tenant_id = c.tenant_id for update;
  select * into o from public.orders where id = c.order_id for update;
  if o.provider_order_id is null then return false; end if;
  if m.status = 'active' and not s.cancel_at_period_end and s.current_period_end = c.period_end and o.status = 'created' and c.amount_minor <= m.limit_minor and app.user_has_permission(m.user_id, m.tenant_id, 'billing.manage') then
    begin
      declare q jsonb := app.renewal_quote(c.tenant_id, m.billing);
      begin v_same := (q ->> 'total_minor')::bigint = c.amount_minor and (q ->> 'plan_version_id')::uuid = o.plan_version_id and q ->> 'billing_interval' = o.billing_interval; end;
    exception when raise_exception then v_same := false; end;
  end if;
  if not v_same then
    update public.autopay_charges set status = 'cancelled', done_at = now() where id = c.id;
    update public.orders set status = 'expired' where id = o.id and status in ('created','failed');
    return false;
  end if;
  update public.autopay_charges set status = 'sent', sent_at = now() where id = c.id;
  return true;
end $$;
create function public.autopay_refused(p_charge uuid, p_reason text) returns void language sql security definer set search_path = '' as $$ select app.fail_autopay(p_charge, p_reason) $$;
create function public.autopay_tidied(p_mandate uuid, p_what text) returns void language sql security definer set search_path = '' as $$
  update public.autopay_mandates set approval_returned = approval_returned or p_what = 'return', cleared = cleared or (p_what = 'clear' and status = 'stopped') where id = p_mandate $$;

revoke all on function app.autopay_on(uuid), app.renewal_quote(uuid, jsonb), app.stop_mandate(uuid, text), app.fail_autopay(uuid, text), app.autopay_order_moved(), app.autopay_one_at_a_time(), app.autopay_terms(uuid),
  public.autopay_offer(uuid), public.stop_autopay(uuid), public.begin_autopay(uuid, uuid, text, text), public.attach_autopay_order(uuid, text, text), public.record_autopay_approval(text, text, text, bigint, text, text),
  public.end_autopay_token(text, text), public.run_autopay(text), public.autopay_announced(uuid, text, timestamptz), public.claim_autopay(uuid), public.autopay_refused(uuid, text), public.autopay_tidied(uuid, text) from public, anon, authenticated;
grant execute on function public.begin_autopay(uuid, uuid, text, text), public.attach_autopay_order(uuid, text, text), public.record_autopay_approval(text, text, text, bigint, text, text),
  public.end_autopay_token(text, text), public.run_autopay(text), public.autopay_announced(uuid, text, timestamptz), public.claim_autopay(uuid), public.autopay_refused(uuid, text), public.autopay_tidied(uuid, text) to service_role;
grant execute on function public.autopay_offer(uuid), public.stop_autopay(uuid) to authenticated;

update public.help_articles set body = replace(body, 'We don’t charge you automatically. Before your period ends, choose Renew now and pay.', 'We don’t charge you automatically unless you turn that on. Before your period ends, choose Renew now and pay.') where slug = 'renew-or-change-plan';
insert into public.help_articles (slug, section, title, summary, body, is_published, sort_order) values
('automatic-renewal', 'billing', 'Renew your plan automatically', 'Approve it once, and hear the amount and date before every charge.', 'Open Subscription and billing and find Automatic renewal. If you don’t see it, it isn’t available for your plan yet, and you renew yourself.

1. Enter the mobile number linked to your card or UPI, and press Turn on.
2. Approve it with your bank or UPI app. We take ₹1 to check it works, and send it back.

## Before each charge

We email the workspace owners the amount and the date at least a day before. We never take more than the limit you approved. If a renewal is higher than that, we ask you to pay it yourself.

## If a charge doesn’t go through

We try up to three times, at least a day apart, and email you each time. You can always pay yourself with Renew now.

## Turning it off

Press Turn off in Billing, at any time before the charge. You can also cancel it in your bank or UPI app. Your plan keeps working until the period you paid for ends.', true, 15)
on conflict (slug) do nothing;
