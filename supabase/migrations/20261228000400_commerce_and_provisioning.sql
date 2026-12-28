-- Quotes, orders, payment recording, fulfilment, trials and the subscription lifecycle.

-- ---------------------------------------------------------------- tenant creation
create function app.unique_slug(p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare v_base text := trim(both '-' from left(trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g')), 38)); v text;
begin
  if length(v_base) < 2 then v_base := 'company'; end if;
  v := v_base;
  while exists (select 1 from public.tenants where slug = v) loop
    v := v_base || '-' || substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6);
  end loop;
  return v;
end $$;

create function app.create_tenant(p_company jsonb, p_source text, p_created_by uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; t record; v_role uuid;
begin
  insert into public.tenants (name, slug, source, business_category, country, state, city, website, gstin, created_by)
  values (trim(p_company ->> 'name'), app.unique_slug(p_company ->> 'name'), p_source, nullif(p_company ->> 'business_category', ''),
          coalesce(nullif(p_company ->> 'country', ''), 'IN'), nullif(p_company ->> 'state', ''), nullif(p_company ->> 'city', ''),
          nullif(p_company ->> 'website', ''), nullif(upper(p_company ->> 'gstin'), ''), p_created_by)
  returning id into v_id;
  for t in select * from public.role_templates order by sort_order loop
    insert into public.roles (tenant_id, key, name, is_system) values (v_id, t.key, t.name, true) returning id into v_role;
    insert into public.role_permissions (tenant_id, role_id, permission_key) select v_id, v_role, unnest(t.permissions);
  end loop;
  insert into public.onboarding_tasks (tenant_id, key, title, description, href, sort_order) values
    (v_id, 'business_profile', 'Tell us about your business', 'Audience, goals and what you sell. Every AI agent will read this first.', 'onboarding', 1),
    (v_id, 'first_brand', 'Create your first brand', 'Colours, website and tone of voice.', 'brands', 2),
    (v_id, 'invite_team', 'Invite a teammate', 'Give people only the access they need.', 'team', 3);
  perform app.audit(v_id, 'tenant.created', 'tenant', v_id::text, jsonb_build_object('source', p_source), null, p_created_by);
  return v_id;
end $$;

create function app.set_subscription(p_tenant uuid, p_version uuid, p_status text, p_origin text, p_interval text, p_currency text,
  p_amount bigint, p_start timestamptz, p_end timestamptz, p_event text, p_meta jsonb default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_old text;
begin
  select status into v_old from public.subscriptions where tenant_id = p_tenant for update;
  insert into public.subscriptions as s (tenant_id, plan_version_id, status, origin, billing_interval, currency, amount_minor,
                                         current_period_start, current_period_end, trial_ends_at)
  values (p_tenant, p_version, p_status, p_origin, p_interval, p_currency, p_amount, p_start, p_end,
          case when p_status = 'trialing' then p_end end)
  on conflict (tenant_id) do update set plan_version_id = excluded.plan_version_id, status = excluded.status, origin = excluded.origin,
    billing_interval = excluded.billing_interval, currency = excluded.currency, amount_minor = excluded.amount_minor,
    current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end,
    trial_ends_at = excluded.trial_ends_at, grace_ends_at = null, cancel_at_period_end = false,
    scheduled_plan_version_id = null, scheduled_interval = null, scheduled_amount_minor = null
  returning id into v_id;
  insert into public.subscription_events (tenant_id, subscription_id, event, from_status, to_status, metadata)
  values (p_tenant, v_id, p_event, v_old, p_status, p_meta || jsonb_build_object('plan_version_id', p_version, 'amount_minor', p_amount,
          'interval', p_interval, 'period_end', p_end));
  return v_id;
end $$;

create function app.email_owners(p_tenant uuid, p_dedupe text, p_template text, p_payload jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  select app.enqueue_email(p_dedupe || ':' || p.id, p.email, p_template,
           p_payload || jsonb_build_object('name', p.full_name, 'company', t.name, 'slug', t.slug))
  from public.tenant_memberships m join public.profiles p on p.id = m.user_id join public.tenants t on t.id = m.tenant_id
  where m.tenant_id = p_tenant and m.is_owner and m.status = 'active'
$$;

-- ---------------------------------------------------------------- quoting: the only place prices are computed
create function app.recurring_addons_minor(p_tenant uuid, p_interval text) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(unit_amount_minor * quantity * app.months(p_interval)), 0)::bigint from public.subscription_addons
  where tenant_id = p_tenant and billing = 'recurring' and cancelled_at is null
$$;

create function app.quote(p_tenant uuid, p_kind text, p_version uuid, p_interval text, p_addon uuid, p_quantity int,
                          p_coupon text, p_currency text, p_country text, p_state text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s record; pl record; ad record; cp record; f record;
  v_price bigint; v_sub bigint; v_disc bigint := 0; v_base bigint; v_tax bigint := 0; v_half bigint;
  v_lines jsonb := '[]'; v_breakdown jsonb := '{}'; v_frac numeric; v_credit bigint; v_addons bigint := 0; v_amt bigint;
  v_rate int := coalesce(app.setting('billing','tax_rate_bps')::int, 0); v_seller_state text := app.setting('company','state');
  v_version uuid := p_version; v_interval text := p_interval; v_label text; v_coupon uuid;
begin
  if p_kind not in ('new','activate','renewal','change','addon') then raise exception 'INVALID_KIND'; end if;
  if p_kind <> 'new' then
    select * into s from public.subscriptions where tenant_id = p_tenant;
    if not found then raise exception 'NO_SUBSCRIPTION'; end if;
    if (select status from public.tenants where id = p_tenant) <> 'active' then raise exception 'TENANT_SUSPENDED'; end if;
    -- Unused time measured in billing intervals. Exceeds 1 when the customer has already renewed early.
    v_frac := greatest(extract(epoch from s.current_period_end - now())
              / extract(epoch from s.current_period_end - (s.current_period_end - make_interval(months => app.months(s.billing_interval)))), 0);
  end if;

  if p_kind in ('new','activate','change') then
    select p.*, pr.amount_minor into pl from public.plans p
      join public.plan_prices pr on pr.plan_version_id = p.current_version_id and pr.billing_interval = p_interval and pr.currency = p_currency
      where p.current_version_id = p_version and p.status = 'active' and p.visibility = 'public' and not p.is_contact_sales;
    if not found then raise exception 'PLAN_NOT_AVAILABLE'; end if;
    v_price := pl.amount_minor;
    v_label := pl.name || ' plan (' || p_interval || ')';
  end if;

  if p_kind = 'new' then
    v_sub := v_price; v_lines := jsonb_build_array(jsonb_build_object('label', v_label, 'amount_minor', v_price));
  elsif p_kind = 'activate' then
    if s.status in ('active','past_due','grace_period') and s.amount_minor > 0 and app.subscription_access(p_tenant) = 'ok' then
      raise exception 'ALREADY_SUBSCRIBED'; end if;
    v_addons := app.recurring_addons_minor(p_tenant, p_interval);
    v_sub := v_price + v_addons; v_lines := jsonb_build_array(jsonb_build_object('label', v_label, 'amount_minor', v_price));
    if v_addons > 0 then v_lines := v_lines || jsonb_build_object('label', 'Recurring add-ons', 'amount_minor', v_addons); end if;
  elsif p_kind = 'renewal' then
    if s.status not in ('active','past_due','grace_period') then raise exception 'NOT_RENEWABLE'; end if;
    if s.current_period_end > now() + interval '30 days' then raise exception 'RENEWAL_TOO_EARLY'; end if;
    -- A scheduled change starts when the paid period ends, so its renewal cannot be bought before then.
    if s.scheduled_plan_version_id is not null and s.current_period_end > now() then raise exception 'RENEWAL_TOO_EARLY'; end if;
    v_version := coalesce(s.scheduled_plan_version_id, s.plan_version_id);
    v_interval := coalesce(s.scheduled_interval, s.billing_interval);
    v_price := coalesce(s.scheduled_amount_minor, s.amount_minor);
    p_currency := s.currency;
    v_addons := app.recurring_addons_minor(p_tenant, v_interval);
    v_sub := v_price + v_addons;
    v_lines := jsonb_build_array(jsonb_build_object('label', (select p.name from public.plans p join public.plan_versions v on v.plan_id = p.id
      where v.id = v_version) || ' plan renewal (' || v_interval || ')', 'amount_minor', v_price));
    if v_addons > 0 then v_lines := v_lines || jsonb_build_object('label', 'Recurring add-ons', 'amount_minor', v_addons); end if;
  elsif p_kind = 'change' then
    if s.status <> 'active' or s.amount_minor = 0 or s.currency <> p_currency then raise exception 'NOT_CHANGEABLE'; end if;
    if s.plan_version_id = p_version and s.billing_interval = p_interval then raise exception 'SAME_PLAN'; end if;
    if s.billing_interval = p_interval then
      if v_price <= s.amount_minor then raise exception 'NOT_AN_UPGRADE'; end if;
      v_amt := round(v_price * v_frac); v_credit := round(s.amount_minor * v_frac);
      v_lines := jsonb_build_array(jsonb_build_object('label', v_label || ', rest of current period', 'amount_minor', v_amt));
    else
      if v_price::numeric / app.months(p_interval) < s.amount_minor::numeric / app.months(s.billing_interval)
         and not exists (select 1 from public.plan_versions v where v.id = s.plan_version_id and v.plan_id = pl.id) then
        raise exception 'NOT_AN_UPGRADE'; end if;
      v_addons := app.recurring_addons_minor(p_tenant, p_interval);
      v_amt := v_price + v_addons;
      v_credit := round((s.amount_minor + app.recurring_addons_minor(p_tenant, s.billing_interval)) * v_frac);
      v_lines := jsonb_build_array(jsonb_build_object('label', v_label, 'amount_minor', v_price));
      if v_addons > 0 then v_lines := v_lines || jsonb_build_object('label', 'Recurring add-ons', 'amount_minor', v_addons); end if;
    end if;
    v_sub := v_amt - v_credit;
    if v_sub <= 0 then raise exception 'NOT_AN_UPGRADE'; end if;
    v_lines := v_lines || jsonb_build_object('label', 'Credit for unused time', 'amount_minor', -v_credit);
  else
    if s.status <> 'active' or app.subscription_access(p_tenant) <> 'ok' then raise exception 'NOT_CHANGEABLE'; end if;
    if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then raise exception 'INVALID_QUANTITY'; end if;
    select * into ad from public.addons where id = p_addon and status = 'active' and currency = s.currency;
    if not found then raise exception 'ADDON_NOT_AVAILABLE'; end if;
    p_currency := ad.currency;
    select * into f from public.features where key = ad.feature_key;
    -- Never charge for something that cannot be used yet. Staff lift this by changing the module's release status.
    if exists (select 1 from public.features x where x.key in (f.key, f.requires_feature) and x.category = 'module' and x.release_status = 'in_development') then
      raise exception 'ADDON_NOT_RELEASED'; end if;
    if f.requires_feature is not null and not app.feature_access(p_tenant, f.requires_feature) then raise exception 'ADDON_INCOMPATIBLE'; end if;
    if ad.billing = 'one_time' and f.limit_type <> 'monthly' then raise exception 'ADDON_INCOMPATIBLE'; end if;
    if f.limit_type = 'boolean' and app.feature_access(p_tenant, f.key) then raise exception 'ADDON_ALREADY_ACTIVE'; end if;
    v_price := null;
    v_sub := case ad.billing when 'one_time' then ad.amount_minor * p_quantity
             else round(ad.amount_minor * p_quantity * app.months(s.billing_interval) * v_frac) end;
    v_sub := greatest(v_sub, 100);
    v_lines := jsonb_build_array(jsonb_build_object('label', ad.name || ' × ' || p_quantity
      || case ad.billing when 'recurring' then ', rest of current period' else '' end, 'amount_minor', v_sub));
  end if;

  if nullif(trim(p_coupon), '') is not null then
    if p_kind not in ('new','activate') then raise exception 'COUPON_NOT_APPLICABLE'; end if;
    select * into cp from public.coupons where code = upper(trim(p_coupon)) and is_active and currency = p_currency
      and (valid_until is null or valid_until > now()) and (plan_codes is null or pl.code = any (plan_codes));
    if not found then raise exception 'COUPON_INVALID'; end if;
    if cp.max_redemptions is not null and cp.max_redemptions <= (select count(*) from public.coupon_redemptions where coupon_id = cp.id)
       + (select count(*) from public.orders where coupon_id = cp.id and status in ('created','paid') and created_at > now() - interval '30 minutes')
      then raise exception 'COUPON_EXHAUSTED'; end if;
    if p_tenant is not null and exists (select 1 from public.coupon_redemptions where coupon_id = cp.id and tenant_id = p_tenant)
      then raise exception 'COUPON_ALREADY_USED'; end if;
    v_coupon := cp.id;
    v_disc := least(v_sub, coalesce(cp.amount_off_minor, round(v_sub * cp.percent_off / 100.0)::bigint));
  end if;

  v_base := v_sub - v_disc;
  if coalesce(p_country, 'IN') = 'IN' and v_rate > 0 then
    if p_state = v_seller_state then
      v_half := round(v_base * v_rate / 20000.0); v_tax := v_half * 2;
      v_breakdown := jsonb_build_object('rate_bps', v_rate, 'cgst_minor', v_half, 'sgst_minor', v_half);
    else
      v_tax := round(v_base * v_rate / 10000.0);
      v_breakdown := jsonb_build_object('rate_bps', v_rate, 'igst_minor', v_tax);
    end if;
  end if;
  return jsonb_build_object('kind', p_kind, 'plan_version_id', v_version, 'billing_interval', v_interval, 'plan_amount_minor', v_price,
    'currency', p_currency, 'subtotal_minor', v_sub, 'discount_minor', v_disc, 'tax_minor', v_tax, 'total_minor', v_base + v_tax,
    'tax_breakdown', v_breakdown, 'lines', v_lines, 'coupon_id', v_coupon);
end $$;

create function app.assert_can_buy(p_user uuid, p_tenant uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_tenant is not null and not app.user_has_permission(p_user, p_tenant, 'billing.manage') then
    raise exception 'FORBIDDEN:billing.manage' using errcode = '42501';
  end if;
end $$;

create function public.quote_order(p_user uuid, p_tenant uuid, p_kind text, p_version uuid default null, p_interval text default null,
  p_addon uuid default null, p_quantity int default 1, p_coupon text default null, p_currency text default 'INR',
  p_country text default 'IN', p_state text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_can_buy(p_user, p_tenant);
  return app.quote(p_tenant, p_kind, p_version, p_interval, p_addon, p_quantity, p_coupon, p_currency, p_country, p_state);
end $$;

create function public.create_order(p_user uuid, p_tenant uuid, p_kind text, p_provider text, p_version uuid default null,
  p_interval text default null, p_addon uuid default null, p_quantity int default 1, p_coupon text default null,
  p_currency text default 'INR', p_company jsonb default '{}', p_billing jsonb default '{}') returns public.orders
language plpgsql security definer set search_path = '' as $$
declare q jsonb; o public.orders;
begin
  perform app.assert_can_buy(p_user, p_tenant);
  if not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then raise exception 'EMAIL_NOT_VERIFIED'; end if;
  if p_kind = 'new' and length(trim(coalesce(p_company ->> 'name', ''))) < 2 then raise exception 'COMPANY_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('order:' || p_user, 0));
  q := app.quote(p_tenant, p_kind, p_version, p_interval, p_addon, p_quantity, p_coupon, p_currency, p_billing ->> 'country', p_billing ->> 'state');

  -- A double click or a page reload reuses the open order, so it can only ever be paid once.
  select * into o from public.orders where user_id = p_user and tenant_id is not distinct from p_tenant and kind = p_kind and provider = p_provider
    and status in ('created','failed') and plan_version_id is not distinct from (q ->> 'plan_version_id')::uuid
    and billing_interval is not distinct from q ->> 'billing_interval' and addon_id is not distinct from p_addon and quantity = coalesce(p_quantity, 1)
    and coupon_id is not distinct from (q ->> 'coupon_id')::uuid and company = p_company and billing_details = p_billing
    and created_at > now() - interval '30 minutes' and (p_kind in ('change','addon') or total_minor = (q ->> 'total_minor')::bigint)
    order by created_at desc limit 1;
  if found then return o; end if;

  insert into public.orders (user_id, tenant_id, kind, plan_version_id, billing_interval, addon_id, quantity, currency, plan_amount_minor,
    subtotal_minor, discount_minor, tax_minor, total_minor, tax_breakdown, lines, coupon_id, company, billing_details, provider)
  values (p_user, p_tenant, p_kind, (q ->> 'plan_version_id')::uuid, q ->> 'billing_interval', p_addon, coalesce(p_quantity, 1), q ->> 'currency',
    (q ->> 'plan_amount_minor')::bigint, (q ->> 'subtotal_minor')::bigint, (q ->> 'discount_minor')::bigint, (q ->> 'tax_minor')::bigint,
    (q ->> 'total_minor')::bigint, q -> 'tax_breakdown', q -> 'lines', (q ->> 'coupon_id')::uuid, p_company, p_billing, p_provider)
  returning * into o;
  perform app.audit(p_tenant, 'order.created', 'order', o.id::text, jsonb_build_object('kind', p_kind, 'total_minor', o.total_minor), null, p_user);
  return o;
end $$;

create function public.attach_provider_order(p_order uuid, p_provider_order_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  update public.orders set provider_order_id = p_provider_order_id where id = p_order and provider_order_id is null;
  select provider_order_id into v from public.orders where id = p_order;   -- first writer wins
  return v;
end $$;

-- ---------------------------------------------------------------- payment recording (kept separate from fulfilment on purpose)
create function app.mark_paid(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'paid', paid_at = now() where id = p_order;
  insert into public.tenant_provisioning_jobs (order_id) values (p_order) on conflict (order_id) do nothing;
end $$;

create function public.record_payment(p_provider text, p_provider_order_id text, p_provider_payment_id text,
                                      p_amount bigint, p_currency text, p_method text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where provider = p_provider and provider_order_id = p_provider_order_id for update;
  if not found then return jsonb_build_object('outcome', 'unknown_order'); end if;
  if exists (select 1 from public.payments where provider = p_provider and provider_payment_id = p_provider_payment_id and status in ('captured','duplicate','amount_mismatch')) then
    return jsonb_build_object('outcome', 'already_recorded', 'order_id', o.id);
  end if;
  if p_amount <> o.total_minor or upper(p_currency) <> o.currency then
    insert into public.payments (order_id, provider, provider_payment_id, status, amount_minor, currency, method)
      values (o.id, p_provider, p_provider_payment_id, 'amount_mismatch', p_amount, upper(p_currency), p_method);
    perform app.audit(o.tenant_id, 'payment.amount_mismatch', 'order', o.id::text, jsonb_build_object('expected', o.total_minor, 'received', p_amount));
    return jsonb_build_object('outcome', 'amount_mismatch', 'order_id', o.id);
  end if;
  if o.status in ('paid','fulfilled') then
    insert into public.payments (order_id, provider, provider_payment_id, status, amount_minor, currency, method)
      values (o.id, p_provider, p_provider_payment_id, 'duplicate', p_amount, upper(p_currency), p_method);
    perform app.audit(o.tenant_id, 'payment.duplicate_needs_refund', 'order', o.id::text, jsonb_build_object('payment', p_provider_payment_id));
    return jsonb_build_object('outcome', 'duplicate_payment', 'order_id', o.id);
  end if;
  insert into public.payments (order_id, provider, provider_payment_id, status, amount_minor, currency, method)
    values (o.id, p_provider, p_provider_payment_id, 'captured', p_amount, upper(p_currency), p_method);
  perform app.mark_paid(o.id);
  perform app.audit(o.tenant_id, 'payment.captured', 'order', o.id::text, jsonb_build_object('amount_minor', p_amount, 'provider', p_provider));
  return jsonb_build_object('outcome', 'recorded', 'order_id', o.id);
end $$;

create function public.record_payment_failure(p_provider text, p_provider_order_id text, p_provider_payment_id text,
  p_amount bigint, p_currency text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where provider = p_provider and provider_order_id = p_provider_order_id for update;
  if not found then return jsonb_build_object('outcome', 'unknown_order'); end if;
  insert into public.payments (order_id, provider, provider_payment_id, status, amount_minor, currency, failure_reason)
    values (o.id, p_provider, p_provider_payment_id, 'failed', p_amount, upper(p_currency), left(p_reason, 500)) on conflict do nothing;
  if o.status = 'created' then update public.orders set status = 'failed' where id = o.id; end if;
  return jsonb_build_object('outcome', 'recorded', 'order_id', o.id);
end $$;

-- A 100%-discounted or free order has nothing to charge.
create function public.complete_free_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.total_minor is distinct from 0 then raise exception 'ORDER_NOT_FREE'; end if;
  if o.status in ('created','failed') then perform app.mark_paid(o.id); end if;
end $$;

-- ---------------------------------------------------------------- invoices
create function app.issue_invoice(o public.orders, p_tenant uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ist timestamp := now() at time zone 'Asia/Kolkata'; v_fy int; v_series text; v_n int;
begin
  if o.total_minor = 0 or exists (select 1 from public.invoices where order_id = o.id) then return; end if;
  v_fy := extract(year from v_ist)::int - case when extract(month from v_ist) < 4 then 1 else 0 end;   -- Indian financial year
  v_series := coalesce(app.setting('billing','invoice_prefix'), 'INV') || '/' || lpad((v_fy % 100)::text, 2, '0') || lpad(((v_fy + 1) % 100)::text, 2, '0');
  -- The row lock is held to commit, so numbers are consecutive with no gaps.
  insert into app.invoice_counters as c (series, last_number) values (v_series, 1)
    on conflict (series) do update set last_number = c.last_number + 1 returning last_number into v_n;
  insert into public.invoices (number, tenant_id, order_id, currency, subtotal_minor, discount_minor, tax_minor, total_minor, tax_breakdown, lines, seller, buyer)
  values (v_series || '/' || lpad(v_n::text, 5, '0'), p_tenant, o.id, o.currency, o.subtotal_minor, o.discount_minor, o.tax_minor, o.total_minor,
          o.tax_breakdown, o.lines, (select value from public.platform_settings where key = 'company'), o.billing_details);
end $$;

-- ---------------------------------------------------------------- fulfilment
create function app.fulfil_order(p_order uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; s public.subscriptions; ad public.addons; v_tenant uuid; v_now timestamptz := now(); v_start timestamptz; v_end timestamptz; v_origin text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status = 'fulfilled' then return o.tenant_id; end if;
  if o.status <> 'paid' then raise exception 'ORDER_NOT_PAID'; end if;
  v_tenant := o.tenant_id;
  v_origin := case when o.plan_amount_minor = 0 then 'complimentary' else 'purchase' end;

  if o.kind = 'new' then
    v_tenant := app.create_tenant(o.company, 'self_service', o.user_id);
    perform app.set_subscription(v_tenant, o.plan_version_id, 'active', v_origin, o.billing_interval, o.currency, o.plan_amount_minor,
      v_now, v_now + make_interval(months => app.months(o.billing_interval)), 'subscription.started', jsonb_build_object('order_id', o.id));
    insert into public.tenant_memberships (tenant_id, user_id, is_owner) values (v_tenant, o.user_id, true);
    update public.orders set tenant_id = v_tenant where id = o.id;
    perform app.email_owners(v_tenant, 'welcome:' || v_tenant, 'welcome');
  else
    select * into s from public.subscriptions where tenant_id = v_tenant for update;
    if o.kind = 'activate' or (o.kind in ('change','renewal') and s.status not in ('active','past_due','grace_period')) then
      v_end := v_now + make_interval(months => app.months(o.billing_interval));
      perform app.set_subscription(v_tenant, o.plan_version_id, 'active', v_origin, o.billing_interval, o.currency, o.plan_amount_minor,
        v_now, v_end, 'subscription.activated', jsonb_build_object('order_id', o.id));
    elsif o.kind = 'renewal' then
      -- Renewing early extends the end and leaves the running quota window untouched.
      v_start := case when s.current_period_end > v_now then s.current_period_start else s.current_period_end end;
      v_end := s.current_period_end + make_interval(months => app.months(o.billing_interval));
      perform app.set_subscription(v_tenant, o.plan_version_id, 'active', 'purchase', o.billing_interval, o.currency, o.plan_amount_minor,
        v_start, v_end, 'subscription.renewed', jsonb_build_object('order_id', o.id));
    elsif o.kind = 'change' then
      if s.billing_interval = o.billing_interval then v_start := s.current_period_start; v_end := s.current_period_end;
      else v_start := v_now; v_end := v_now + make_interval(months => app.months(o.billing_interval)); end if;
      perform app.set_subscription(v_tenant, o.plan_version_id, 'active', 'purchase', o.billing_interval, o.currency, o.plan_amount_minor,
        v_start, v_end, 'subscription.upgraded', jsonb_build_object('order_id', o.id));
    elsif o.kind = 'addon' then
      select * into ad from public.addons where id = o.addon_id;
      insert into public.subscription_addons (tenant_id, addon_id, order_id, quantity, billing, unit_amount_minor, expires_at)
      values (v_tenant, ad.id, o.id, o.quantity, ad.billing, ad.amount_minor,
              case ad.billing when 'one_time' then app.usage_period_start(v_tenant, 'monthly') + interval '1 month' end);
      insert into public.subscription_events (tenant_id, subscription_id, event, metadata)
        values (v_tenant, s.id, 'addon.purchased', jsonb_build_object('addon', ad.code, 'quantity', o.quantity, 'order_id', o.id));
    end if;
    perform app.email_owners(v_tenant, 'order:' || o.id, 'payment_received', jsonb_build_object('total_minor', o.total_minor, 'currency', o.currency));
  end if;

  if o.coupon_id is not null then
    insert into public.coupon_redemptions (order_id, coupon_id, tenant_id) values (o.id, o.coupon_id, v_tenant);
  end if;
  perform app.issue_invoice(o, v_tenant);
  update public.orders set status = 'fulfilled', fulfilled_at = v_now where id = o.id;
  perform app.audit(v_tenant, 'order.fulfilled', 'order', o.id::text, jsonb_build_object('kind', o.kind), 'system', o.user_id);
  return v_tenant;
end $$;

create function public.run_provisioning(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.tenant_provisioning_jobs; v_tenant uuid; v_err text;
begin
  select * into j from public.tenant_provisioning_jobs where order_id = p_order for update;
  if not found then return jsonb_build_object('status', 'no_job'); end if;
  if j.status = 'succeeded' then return jsonb_build_object('status', 'succeeded', 'tenant_id', j.tenant_id); end if;
  begin
    v_tenant := app.fulfil_order(p_order);           -- all-or-nothing: an error rolls back to here, not past the payment
  exception when others then
    get stacked diagnostics v_err = message_text;
    update public.tenant_provisioning_jobs set attempts = attempts + 1, last_error = v_err,
      status = case when attempts + 1 >= 8 then 'needs_attention' else 'failed' end,
      next_attempt_at = now() + make_interval(mins => power(2, least(attempts, 7))::int) where id = j.id;
    return jsonb_build_object('status', 'failed', 'error', v_err);
  end;
  update public.tenant_provisioning_jobs set status = 'succeeded', attempts = attempts + 1, tenant_id = v_tenant, last_error = null, completed_at = now() where id = j.id;
  return jsonb_build_object('status', 'succeeded', 'tenant_id', v_tenant);
end $$;

-- ---------------------------------------------------------------- trials
create function public.start_trial(p_user uuid, p_version uuid, p_interval text, p_company jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pl record; v_tenant uuid;
begin
  if not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then raise exception 'EMAIL_NOT_VERIFIED'; end if;
  if length(trim(coalesce(p_company ->> 'name', ''))) < 2 then raise exception 'COMPANY_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('trial:' || p_user, 0));
  if exists (select 1 from public.tenants where created_by = p_user and source = 'self_service')
     or (nullif(p_company ->> 'gstin', '') is not null and exists (select 1 from public.tenants where gstin = upper(p_company ->> 'gstin')))
    then raise exception 'TRIAL_ALREADY_USED'; end if;
  select p.*, pr.amount_minor, pr.currency into pl from public.plans p
    join public.plan_prices pr on pr.plan_version_id = p.current_version_id and pr.billing_interval = p_interval and pr.currency = 'INR'
    where p.current_version_id = p_version and p.status = 'active' and p.visibility = 'public' and p.trial_days > 0 and not p.is_contact_sales;
  if not found then raise exception 'TRIAL_NOT_AVAILABLE'; end if;
  v_tenant := app.create_tenant(p_company, 'self_service', p_user);
  perform app.set_subscription(v_tenant, p_version, 'trialing', 'trial', p_interval, pl.currency, pl.amount_minor,
    now(), now() + make_interval(days => pl.trial_days), 'trial.started');
  insert into public.tenant_memberships (tenant_id, user_id, is_owner) values (v_tenant, p_user, true);
  perform app.email_owners(v_tenant, 'welcome:' || v_tenant, 'welcome');
  return v_tenant;
end $$;

-- ---------------------------------------------------------------- customer self-management
create function public.schedule_plan_change(p_tenant uuid, p_version uuid, p_interval text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_price bigint; s public.subscriptions;
begin
  perform app.require(p_tenant, 'billing.manage');
  select * into s from public.subscriptions where tenant_id = p_tenant for update;
  if s.status not in ('active','past_due','grace_period') then raise exception 'NOT_CHANGEABLE'; end if;
  select pr.amount_minor into v_price from public.plans p join public.plan_prices pr on pr.plan_version_id = p.current_version_id
    where p.current_version_id = p_version and p.status = 'active' and p.visibility = 'public' and not p.is_contact_sales
      and pr.billing_interval = p_interval and pr.currency = s.currency;
  if not found then raise exception 'PLAN_NOT_AVAILABLE'; end if;
  update public.subscriptions set scheduled_plan_version_id = p_version, scheduled_interval = p_interval, scheduled_amount_minor = v_price where id = s.id;
  insert into public.subscription_events (tenant_id, subscription_id, event, metadata)
    values (p_tenant, s.id, 'plan_change.scheduled', jsonb_build_object('plan_version_id', p_version, 'interval', p_interval));
  perform app.audit(p_tenant, 'subscription.change_scheduled', 'subscription', s.id::text, jsonb_build_object('plan_version_id', p_version));
end $$;
create function public.clear_scheduled_change(p_tenant uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'billing.manage');
  update public.subscriptions set scheduled_plan_version_id = null, scheduled_interval = null, scheduled_amount_minor = null where tenant_id = p_tenant;
  perform app.audit(p_tenant, 'subscription.change_unscheduled', 'subscription', null);
end $$;
create function public.set_cancel_at_period_end(p_tenant uuid, p_cancel boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  perform app.require(p_tenant, 'billing.manage');
  select * into s from public.subscriptions where tenant_id = p_tenant for update;
  if s.status not in ('trialing','active','past_due','grace_period') then raise exception 'NOT_CHANGEABLE'; end if;
  update public.subscriptions set cancel_at_period_end = p_cancel where id = s.id;
  insert into public.subscription_events (tenant_id, subscription_id, event) values (p_tenant, s.id, case when p_cancel then 'cancellation.requested' else 'cancellation.withdrawn' end);
  perform app.audit(p_tenant, case when p_cancel then 'subscription.cancel_requested' else 'subscription.cancel_withdrawn' end, 'subscription', s.id::text);
end $$;
create function public.cancel_addon(p_subscription_addon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.subscription_addons;
begin
  select * into a from public.subscription_addons where id = p_subscription_addon;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.require(a.tenant_id, 'billing.manage');
  if a.billing <> 'recurring' then raise exception 'NOT_CHANGEABLE'; end if;
  update public.subscription_addons set cancelled_at = now(),
    expires_at = (select current_period_end from public.subscriptions where tenant_id = a.tenant_id) where id = a.id and cancelled_at is null;
  perform app.audit(a.tenant_id, 'addon.cancelled', 'subscription_addon', a.id::text);
end $$;

-- ---------------------------------------------------------------- lifecycle job (idempotent; run every few minutes)
create function app.transition(p_tenant uuid, p_to text, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_from text; v_id uuid;
begin
  select id, status into v_id, v_from from public.subscriptions where tenant_id = p_tenant for update;
  if v_from = p_to then return; end if;
  update public.subscriptions set status = p_to where id = v_id;
  insert into public.subscription_events (tenant_id, subscription_id, event, from_status, to_status) values (p_tenant, v_id, p_event, v_from, p_to);
  perform app.audit(p_tenant, p_event, 'subscription', v_id::text, jsonb_build_object('from', v_from, 'to', p_to), 'system');
end $$;

create function public.run_subscription_lifecycle() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_grace int := coalesce(app.setting('billing','grace_days')::int, 7); v_jobs int := 0; v_exp int; v_end timestamptz;
begin
  for r in select * from public.subscriptions where status in ('trialing','active','past_due','grace_period','suspended')
           and current_period_end <= now() for update skip locked loop
    n := n + 1;
    if r.status = 'trialing' then
      perform app.transition(r.tenant_id, 'expired', 'trial.expired');
      perform app.email_owners(r.tenant_id, 'trial_expired:' || r.id || r.current_period_end, 'trial_expired');
    elsif r.status = 'suspended' then
      if r.current_period_end + make_interval(days => v_grace + 30) <= now() then perform app.transition(r.tenant_id, 'expired', 'subscription.expired');
      else n := n - 1; end if;
    elsif r.cancel_at_period_end then
      perform app.transition(r.tenant_id, 'cancelled', 'subscription.cancelled');
    elsif r.amount_minor = 0 and r.origin = 'complimentary' and app.recurring_addons_minor(r.tenant_id, r.billing_interval) = 0
          and exists (select 1 from public.plan_prices where plan_version_id = r.plan_version_id and billing_interval = r.billing_interval and amount_minor = 0) then
      v_end := r.current_period_end;                       -- genuinely free plan: roll forward
      while v_end <= now() loop v_end := v_end + make_interval(months => app.months(r.billing_interval)); end loop;
      update public.subscriptions set current_period_start = v_end - make_interval(months => app.months(r.billing_interval)), current_period_end = v_end where id = r.id;
    elsif r.current_period_end + make_interval(days => v_grace) <= now() then
      perform app.transition(r.tenant_id, 'suspended', 'subscription.suspended');
      perform app.email_owners(r.tenant_id, 'suspended:' || r.id || r.current_period_end, 'subscription_suspended');
    elsif r.status = 'active' then
      update public.subscriptions set grace_ends_at = r.current_period_end + make_interval(days => v_grace) where id = r.id;
      perform app.transition(r.tenant_id, 'past_due', 'subscription.past_due');
      perform app.email_owners(r.tenant_id, 'past_due:' || r.id || r.current_period_end, 'payment_due');
    elsif r.status = 'past_due' and r.current_period_end + interval '1 day' <= now() then
      perform app.transition(r.tenant_id, 'grace_period', 'subscription.grace_period');
    else n := n - 1; end if;
  end loop;

  for r in select * from public.subscriptions where not cancel_at_period_end and current_period_end between now() and now() + interval '7 days' and status in ('active','trialing') loop
    if r.status = 'trialing' and r.current_period_end < now() + interval '3 days' then
      perform app.email_owners(r.tenant_id, 'trial_ending:' || r.id || r.current_period_end, 'trial_ending', jsonb_build_object('ends_at', r.current_period_end));
    elsif r.status = 'active' and r.amount_minor > 0 then
      perform app.email_owners(r.tenant_id, 'renewal_due:' || r.id || r.current_period_end, 'renewal_due', jsonb_build_object('ends_at', r.current_period_end));
    end if;
  end loop;

  for r in select order_id from public.tenant_provisioning_jobs where status in ('pending','failed') and next_attempt_at <= now() limit 50 loop
    perform public.run_provisioning(r.order_id); v_jobs := v_jobs + 1;
  end loop;
  v_exp := app.expire_reservations();
  update public.invitations set status = 'expired' where status = 'pending' and expires_at <= now();
  update public.orders set status = 'expired' where status in ('created','failed') and created_at < now() - interval '2 days';
  delete from app.rate_limits where window_start < now() - interval '2 days';
  return jsonb_build_object('transitions', n, 'provisioning_jobs', v_jobs, 'reservations_expired', v_exp);
end $$;
