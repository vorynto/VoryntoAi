-- Team management and Super Admin operations. All writes that could escalate privilege go through these functions.

-- ---------------------------------------------------------------- roles
-- Nobody can hand out a permission they do not hold themselves.
create function app.assert_can_grant(p_tenant uuid, p_permissions text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select k into v from unnest(p_permissions) k where not app.has_permission(p_tenant, k) limit 1;
  if v is not null then raise exception 'FORBIDDEN:cannot_grant_%', v using errcode = '42501'; end if;
end $$;
create function app.role_keys(p_role uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(permission_key), '{}') from public.role_permissions where role_id = p_role
$$;

create function public.save_role(p_tenant uuid, p_role uuid, p_name text, p_permissions text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_role;
begin
  perform app.require(p_tenant, 'roles.manage');
  perform app.assert_can_grant(p_tenant, p_permissions);
  if exists (select 1 from unnest(p_permissions) k where not exists (select 1 from public.permissions where key = k)) then raise exception 'UNKNOWN_PERMISSION'; end if;
  if v_id is null then
    insert into public.roles (tenant_id, name) values (p_tenant, trim(p_name)) returning id into v_id;
  else
    perform app.assert_can_grant(p_tenant, app.role_keys(v_id));   -- cannot edit a role stronger than your own
    update public.roles set name = trim(p_name) where id = v_id and tenant_id = p_tenant;
    if not found then raise exception 'NOT_FOUND'; end if;
    delete from public.role_permissions where role_id = v_id;
  end if;
  insert into public.role_permissions (tenant_id, role_id, permission_key) select distinct p_tenant, v_id, k from unnest(p_permissions) k;
  perform app.audit(p_tenant, case when p_role is null then 'role.created' else 'role.updated' end, 'role', v_id::text,
                    jsonb_build_object('name', p_name, 'permissions', to_jsonb(p_permissions)));
  return v_id;
end $$;
create function public.delete_role(p_tenant uuid, p_role uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'roles.manage');
  perform app.assert_can_grant(p_tenant, app.role_keys(p_role));
  if exists (select 1 from public.tenant_memberships where role_id = p_role)
     or exists (select 1 from public.invitations where role_id = p_role and status = 'pending') then raise exception 'ROLE_IN_USE'; end if;
  update public.invitations set role_id = null where role_id = p_role and tenant_id = p_tenant;
  delete from public.roles where id = p_role and tenant_id = p_tenant and not is_system;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(p_tenant, 'role.deleted', 'role', p_role::text);
end $$;

-- ---------------------------------------------------------------- invitations
create function app.new_invitation(p_tenant uuid, p_email text, p_role uuid, p_owner boolean, p_brands uuid[], p_by uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex'); v_id uuid; v_email text := lower(trim(p_email));
begin
  if exists (select 1 from public.tenant_memberships m join public.profiles p on p.id = m.user_id where m.tenant_id = p_tenant and p.email = v_email) then
    raise exception 'ALREADY_MEMBER'; end if;
  update public.invitations set status = 'revoked' where tenant_id = p_tenant and email = v_email and status = 'pending';
  insert into public.invitations (tenant_id, email, role_id, is_owner, brand_ids, token_hash, invited_by)
    values (p_tenant, v_email, p_role, p_owner, p_brands, encode(extensions.digest(v_token, 'sha256'), 'hex'), p_by) returning id into v_id;
  -- The sender blanks this payload once the email is out, so the raw token does not linger.
  perform app.enqueue_email('invite:' || v_id, v_email, 'invitation',
    jsonb_build_object('company', (select name from public.tenants where id = p_tenant), 'token', v_token,
                       'invited_by', (select full_name from public.profiles where id = p_by)));
  return v_id;
end $$;

create function public.invite_member(p_tenant uuid, p_email text, p_role uuid, p_brand_ids uuid[] default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.require(p_tenant, 'team.invite');
  if not exists (select 1 from public.roles where id = p_role and tenant_id = p_tenant) then raise exception 'NOT_FOUND'; end if;
  perform app.assert_can_grant(p_tenant, app.role_keys(p_role));
  if p_brand_ids is null then
    if not exists (select 1 from public.tenant_memberships where tenant_id = p_tenant and user_id = auth.uid() and (is_owner or all_brands)) then
      raise exception 'FORBIDDEN:brand_scope' using errcode = '42501'; end if;
  elsif exists (select 1 from unnest(p_brand_ids) b where not app.can_access_brand(p_tenant, b)
                or not exists (select 1 from public.brands where id = b and tenant_id = p_tenant)) then
    raise exception 'FORBIDDEN:brand_scope' using errcode = '42501';
  end if;
  v_id := app.new_invitation(p_tenant, p_email, p_role, false, p_brand_ids, auth.uid());
  perform app.audit(p_tenant, 'member.invited', 'invitation', v_id::text, jsonb_build_object('email', lower(trim(p_email)), 'role_id', p_role));
  return v_id;
end $$;
create function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.invitations;
begin
  select * into v from public.invitations where id = p_invitation;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.require(v.tenant_id, 'team.invite');
  update public.invitations set status = 'revoked' where id = v.id and status = 'pending';
  perform app.audit(v.tenant_id, 'invitation.revoked', 'invitation', v.id::text, jsonb_build_object('email', v.email));
end $$;
create function public.preview_invitation(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('company', t.name, 'email', i.email,
    'status', case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end)
  from public.invitations i join public.tenants t on t.id = i.tenant_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
$$;
create function public.accept_invitation(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.invitations; v_email text; v_member uuid;
begin
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then raise exception 'EMAIL_NOT_VERIFIED'; end if;
  select * into i from public.invitations where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or i.status in ('revoked','expired') or (i.status = 'pending' and i.expires_at <= now()) then raise exception 'INVITATION_INVALID'; end if;
  if i.email <> v_email then raise exception 'INVITATION_EMAIL_MISMATCH'; end if;
  if i.status = 'pending' then
    update public.invitations set status = 'accepted' where id = i.id;     -- frees the seat the membership is about to take
    insert into public.tenant_memberships (tenant_id, user_id, role_id, is_owner, all_brands)
      values (i.tenant_id, auth.uid(), i.role_id, i.is_owner, i.brand_ids is null) returning id into v_member;
    insert into public.membership_brand_access (tenant_id, membership_id, brand_id)
      select i.tenant_id, v_member, b.id from public.brands b where b.tenant_id = i.tenant_id and b.id = any (i.brand_ids);
    update public.onboarding_tasks set completed_at = now() where tenant_id = i.tenant_id and key = 'invite_team' and completed_at is null and not i.is_owner;
    perform app.audit(i.tenant_id, 'member.joined', 'membership', v_member::text, jsonb_build_object('email', v_email));
  end if;
  return (select slug from public.tenants where id = i.tenant_id);
end $$;

-- ---------------------------------------------------------------- members
create function public.update_member(p_tenant uuid, p_membership uuid, p_role uuid, p_status text, p_brand_ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.tenant_memberships;
begin
  perform app.require(p_tenant, 'team.manage');
  select * into m from public.tenant_memberships where id = p_membership and tenant_id = p_tenant for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_owner then raise exception 'OWNER_PROTECTED'; end if;
  if m.user_id = auth.uid() then raise exception 'CANNOT_EDIT_SELF'; end if;
  if m.role_id is not null then perform app.assert_can_grant(p_tenant, app.role_keys(m.role_id)); end if;
  if not exists (select 1 from public.roles where id = p_role and tenant_id = p_tenant) then raise exception 'NOT_FOUND'; end if;
  perform app.assert_can_grant(p_tenant, app.role_keys(p_role));
  if not exists (select 1 from public.tenant_memberships where tenant_id = p_tenant and user_id = auth.uid() and (is_owner or all_brands))
     and (p_brand_ids is null or exists (select 1 from unnest(p_brand_ids) b where not app.can_access_brand(p_tenant, b))) then
    raise exception 'FORBIDDEN:brand_scope' using errcode = '42501'; end if;
  update public.tenant_memberships set role_id = p_role, status = p_status, all_brands = p_brand_ids is null where id = m.id;
  delete from public.membership_brand_access where membership_id = m.id;
  insert into public.membership_brand_access (tenant_id, membership_id, brand_id)
    select p_tenant, m.id, b.id from public.brands b where b.tenant_id = p_tenant and b.id = any (p_brand_ids);
  perform app.audit(p_tenant, 'member.updated', 'membership', m.id::text, jsonb_build_object('role_id', p_role, 'status', p_status, 'brands', to_jsonb(p_brand_ids)));
end $$;

create function public.update_company(p_tenant uuid, p_company jsonb, p_profile jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_tenant, 'settings.manage');
  update public.tenants set
    name = coalesce(nullif(trim(p_company ->> 'name'), ''), name),
    business_category = case when p_company ? 'business_category' then nullif(p_company ->> 'business_category', '') else business_category end,
    state = case when p_company ? 'state' then nullif(p_company ->> 'state', '') else state end,
    city = case when p_company ? 'city' then nullif(p_company ->> 'city', '') else city end,
    website = case when p_company ? 'website' then nullif(p_company ->> 'website', '') else website end,
    gstin = case when p_company ? 'gstin' then nullif(upper(p_company ->> 'gstin'), '') else gstin end,
    business_profile = coalesce(p_profile, business_profile),
    onboarding_completed_at = case when p_profile is not null then coalesce(onboarding_completed_at, now()) else onboarding_completed_at end
  where id = p_tenant;
  if p_profile is not null then update public.onboarding_tasks set completed_at = now() where tenant_id = p_tenant and key = 'business_profile' and completed_at is null; end if;
  perform app.audit(p_tenant, 'tenant.updated', 'tenant', p_tenant::text, jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(p_company) k), 'profile', p_profile is not null));
end $$;

create function app.complete_brand_task() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.onboarding_tasks set completed_at = now() where tenant_id = new.tenant_id and key = 'first_brand' and completed_at is null; return null; end $$;
create trigger brands_onboarding after insert on public.brands for each row execute function app.complete_brand_task();

create function public.request_upgrade(p_tenant uuid, p_feature text) returns void
language plpgsql security definer set search_path = '' as $$
declare f text;
begin
  if not app.is_member(p_tenant) then raise exception 'FORBIDDEN:not_a_member' using errcode = '42501'; end if;
  select name into f from public.features where key = p_feature;
  if f is null then raise exception 'NOT_FOUND'; end if;
  perform app.email_owners(p_tenant, 'upgrade:' || p_tenant || p_feature || auth.uid() || current_date, 'upgrade_requested',
    jsonb_build_object('feature', f, 'requested_by', (select coalesce(nullif(full_name, ''), email) from public.profiles where id = auth.uid())));
  perform app.audit(p_tenant, 'upgrade.requested', 'feature', p_feature);
end $$;

create function public.record_consent(p_document text, p_version text, p_ip inet default null, p_user_agent text default null, p_user uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.consent_records (user_id, document, version, ip, user_agent) values (p_user, p_document, p_version, p_ip, left(p_user_agent, 400))
$$;

-- ---------------------------------------------------------------- public catalogue
create function public.get_public_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plans', coalesce((select jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'description', p.description, 'version_id', p.current_version_id,
        'is_recommended', p.is_recommended, 'is_contact_sales', p.is_contact_sales, 'trial_days', p.trial_days,
        'prices', (select coalesce(jsonb_agg(jsonb_build_object('interval', pr.billing_interval, 'currency', pr.currency, 'amount_minor', pr.amount_minor)), '[]')
                   from public.plan_prices pr where pr.plan_version_id = p.current_version_id),
        'entitlements', (select coalesce(jsonb_object_agg(e.feature_key, jsonb_build_object('unlimited', e.is_unlimited, 'limit', e.limit_value)), '{}')
                   from public.plan_entitlements e where e.plan_version_id = p.current_version_id)) order by p.display_order, p.name)
      from public.plans p where p.status = 'active' and p.visibility = 'public' and p.current_version_id is not null), '[]'),
    'features', (select jsonb_agg(to_jsonb(f) order by f.sort_order, f.key) from public.features f),
    'addons', coalesce((select jsonb_agg(to_jsonb(a) order by a.display_order, a.name) from public.addons a where a.status = 'active'), '[]'),
    'settings', (select jsonb_object_agg(key, value) from public.platform_settings where is_public))
$$;

-- ---------------------------------------------------------------- Super Admin API
create function public.admin_save_plan(p_plan uuid, p_meta jsonb, p_prices jsonb, p_entitlements jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_plan uuid := p_plan; v_ver uuid; v_n int; v_changed boolean;
begin
  perform app.require_platform('plans.manage');
  if v_plan is null then
    insert into public.plans (code, name) values (lower(p_meta ->> 'code'), p_meta ->> 'name') returning id into v_plan;
  end if;
  update public.plans set name = p_meta ->> 'name', description = coalesce(p_meta ->> 'description', ''), status = coalesce(p_meta ->> 'status', 'active'),
    visibility = coalesce(p_meta ->> 'visibility', 'public'), is_recommended = coalesce((p_meta ->> 'is_recommended')::boolean, false),
    is_contact_sales = coalesce((p_meta ->> 'is_contact_sales')::boolean, false), trial_days = coalesce((p_meta ->> 'trial_days')::int, 0),
    display_order = coalesce((p_meta ->> 'display_order')::int, 0)
  where id = v_plan returning current_version_id into v_ver;
  if not found then raise exception 'NOT_FOUND'; end if;

  -- Only publish a new version when what the customer pays or gets has actually changed.
  select v_ver is null
    or exists ((select x.billing_interval, x.currency, x.amount_minor from jsonb_to_recordset(p_prices) x(billing_interval text, currency text, amount_minor bigint)
                except select billing_interval, currency, amount_minor from public.plan_prices where plan_version_id = v_ver))
    or exists ((select billing_interval, currency, amount_minor from public.plan_prices where plan_version_id = v_ver
                except select x.billing_interval, x.currency, x.amount_minor from jsonb_to_recordset(p_prices) x(billing_interval text, currency text, amount_minor bigint)))
    or exists ((select x.feature_key, coalesce(x.is_unlimited, false), x.limit_value from jsonb_to_recordset(p_entitlements) x(feature_key text, is_unlimited boolean, limit_value bigint)
                except select feature_key, is_unlimited, limit_value from public.plan_entitlements where plan_version_id = v_ver))
    or exists ((select feature_key, is_unlimited, limit_value from public.plan_entitlements where plan_version_id = v_ver
                except select x.feature_key, coalesce(x.is_unlimited, false), x.limit_value from jsonb_to_recordset(p_entitlements) x(feature_key text, is_unlimited boolean, limit_value bigint)))
  into v_changed;
  if v_changed then
    select coalesce(max(version), 0) + 1 into v_n from public.plan_versions where plan_id = v_plan;
    insert into public.plan_versions (plan_id, version, created_by) values (v_plan, v_n, auth.uid()) returning id into v_ver;
    insert into public.plan_prices (plan_version_id, billing_interval, currency, amount_minor)
      select v_ver, x.billing_interval, coalesce(x.currency, 'INR'), x.amount_minor from jsonb_to_recordset(p_prices) x(billing_interval text, currency text, amount_minor bigint);
    insert into public.plan_entitlements (plan_version_id, feature_key, is_unlimited, limit_value)
      select v_ver, x.feature_key, coalesce(x.is_unlimited, false), x.limit_value from jsonb_to_recordset(p_entitlements) x(feature_key text, is_unlimited boolean, limit_value bigint);
    update public.plans set current_version_id = v_ver where id = v_plan;
  end if;
  perform app.audit(null, case when p_plan is null then 'plan.created' else 'plan.updated' end, 'plan', v_plan::text,
                    jsonb_build_object('meta', p_meta, 'new_version', case when v_changed then v_n end), 'platform_staff');
  return v_plan;
end $$;

create function public.admin_create_company(p_company jsonb, p_owner_email text, p_plan_version uuid, p_interval text, p_mode text,
                                            p_amount bigint, p_ends_at timestamptz, p_note text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid; v_price bigint;
begin
  perform app.require_platform('companies.manage');
  if p_mode not in ('trial','assigned','complimentary') then raise exception 'INVALID_MODE'; end if;
  if p_ends_at <= now() then raise exception 'INVALID_END_DATE'; end if;
  select amount_minor into v_price from public.plan_prices where plan_version_id = p_plan_version and billing_interval = p_interval and currency = 'INR';
  v_price := case p_mode when 'complimentary' then 0 else coalesce(p_amount, v_price) end;
  if v_price is null then raise exception 'PRICE_REQUIRED'; end if;
  v_tenant := app.create_tenant(p_company, 'super_admin', auth.uid());
  perform app.set_subscription(v_tenant, p_plan_version, case p_mode when 'trial' then 'trialing' else 'active' end, p_mode, p_interval, 'INR', v_price,
    now(), p_ends_at, 'subscription.assigned', jsonb_build_object('note', p_note));
  perform app.new_invitation(v_tenant, p_owner_email, null, true, null, auth.uid());
  perform app.audit(v_tenant, 'company.created_by_staff', 'tenant', v_tenant::text, jsonb_build_object('mode', p_mode, 'amount_minor', v_price, 'note', p_note, 'owner', lower(p_owner_email)), 'platform_staff');
  return v_tenant;
end $$;

create function public.admin_assign_subscription(p_tenant uuid, p_plan_version uuid, p_interval text, p_mode text, p_amount bigint, p_ends_at timestamptz, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_price bigint;
begin
  perform app.require_platform('companies.manage');
  if p_mode not in ('trial','assigned','complimentary') then raise exception 'INVALID_MODE'; end if;
  if p_ends_at <= now() then raise exception 'INVALID_END_DATE'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  select amount_minor into v_price from public.plan_prices where plan_version_id = p_plan_version and billing_interval = p_interval and currency = 'INR';
  v_price := case p_mode when 'complimentary' then 0 else coalesce(p_amount, v_price) end;
  if v_price is null then raise exception 'PRICE_REQUIRED'; end if;
  perform app.set_subscription(p_tenant, p_plan_version, case p_mode when 'trial' then 'trialing' else 'active' end, p_mode, p_interval, 'INR', v_price,
    now(), p_ends_at, 'subscription.assigned', jsonb_build_object('note', p_note));
  perform app.audit(p_tenant, 'subscription.assigned', 'tenant', p_tenant::text, jsonb_build_object('mode', p_mode, 'amount_minor', v_price, 'note', p_note), 'platform_staff');
end $$;

create function public.admin_set_company_status(p_tenant uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('companies.manage');
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  update public.tenants set status = p_status, status_reason = p_reason where id = p_tenant;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(p_tenant, 'company.status_' || p_status, 'tenant', p_tenant::text, jsonb_build_object('reason', p_reason), 'platform_staff');
end $$;

create function public.admin_set_override(p_tenant uuid, p_feature text, p_enabled boolean, p_unlimited boolean, p_limit bigint, p_expires_at timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('companies.manage');
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  insert into public.entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, limit_value, expires_at, reason, created_by)
    values (p_tenant, p_feature, p_enabled, p_unlimited, p_limit, p_expires_at, p_reason, auth.uid())
    on conflict (tenant_id, feature_key) do update set is_enabled = excluded.is_enabled, is_unlimited = excluded.is_unlimited, limit_value = excluded.limit_value,
      expires_at = excluded.expires_at, reason = excluded.reason, created_by = excluded.created_by, created_at = now();
  perform app.audit(p_tenant, 'entitlement.overridden', 'feature', p_feature, jsonb_build_object('enabled', p_enabled, 'unlimited', p_unlimited, 'limit', p_limit, 'reason', p_reason), 'platform_staff');
end $$;
create function public.admin_clear_override(p_tenant uuid, p_feature text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('companies.manage');
  delete from public.entitlement_overrides where tenant_id = p_tenant and feature_key = p_feature;
  perform app.audit(p_tenant, 'entitlement.override_removed', 'feature', p_feature, '{}', 'platform_staff');
end $$;

create function public.admin_grant_support_access(p_tenant uuid, p_reason text, p_minutes int default 60) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v timestamptz := now() + make_interval(mins => least(greatest(p_minutes, 5), 240));
begin
  perform app.require_platform('companies.support_access');
  insert into public.support_access_grants (tenant_id, user_id, reason, expires_at) values (p_tenant, auth.uid(), p_reason, v);
  perform app.audit(p_tenant, 'support_access.started', 'tenant', p_tenant::text, jsonb_build_object('reason', p_reason, 'until', v), 'platform_staff');
  return v;
end $$;
create function public.admin_end_support_access(p_tenant uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.support_access_grants set revoked_at = now() where tenant_id = p_tenant and user_id = auth.uid() and revoked_at is null and expires_at > now();
  perform app.audit(p_tenant, 'support_access.ended', 'tenant', p_tenant::text, '{}', 'platform_staff');
end $$;

create function public.admin_retry_provisioning(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform app.require_platform('provisioning.manage');
  r := public.run_provisioning(p_order);
  perform app.audit((r ->> 'tenant_id')::uuid, 'provisioning.retried', 'order', p_order::text, r, 'platform_staff');
  return r;
end $$;

create function public.admin_save_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb;
begin
  perform app.require_platform('settings.manage');
  select value into v_old from public.platform_settings where key = p_key;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.platform_settings set value = p_value where key = p_key;
  perform app.audit(null, 'setting.updated', 'platform_setting', p_key, jsonb_build_object('from', v_old, 'to', p_value), 'platform_staff');
end $$;
create function public.admin_set_release_status(p_feature text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform('plans.manage');
  update public.features set release_status = p_status where key = p_feature;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(null, 'feature.release_status', 'feature', p_feature, jsonb_build_object('status', p_status), 'platform_staff');
end $$;

create function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform app.require_platform('companies.view');
  with s as (select s.*, p.name as plan_name, (s.amount_minor + app.recurring_addons_minor(s.tenant_id, s.billing_interval))::numeric / app.months(s.billing_interval) as mrr
             from public.subscriptions s join public.plan_versions v on v.id = s.plan_version_id join public.plans p on p.id = v.plan_id where s.currency = 'INR'),
       paying as (select * from s where status in ('active','past_due','grace_period') and amount_minor > 0)
  select jsonb_build_object(
    'companies', (select count(*) from public.tenants),
    'new_companies_30d', (select count(*) from public.tenants where created_at > now() - interval '30 days'),
    'users', (select count(*) from public.profiles),
    'status_counts', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from s group by 1) x),
    'mrr_minor', (select coalesce(round(sum(mrr)), 0) from paying), 'paying', (select count(*) from paying),
    'revenue_by_plan', (select coalesce(jsonb_agg(jsonb_build_object('plan', plan_name, 'mrr_minor', round(m), 'count', n) order by m desc), '[]')
                        from (select plan_name, sum(mrr) m, count(*) n from paying group by 1) x),
    'collected_30d_minor', (select coalesce(sum(p.amount_minor), 0) from public.payments p where p.status = 'captured' and p.currency = 'INR' and p.created_at > now() - interval '30 days'),
    'failed_payments_30d', (select count(*) from public.payments where status = 'failed' and created_at > now() - interval '30 days'),
    'needs_refund', (select count(*) from public.payments where status in ('duplicate','amount_mismatch')),
    'provisioning_open', (select count(*) from public.tenant_provisioning_jobs where status <> 'succeeded'),
    'emails_failed', (select count(*) from public.email_outbox where status = 'failed'),
    'webhooks_failed', (select count(*) from public.billing_webhook_events where status = 'failed'),
    'new_leads', (select count(*) from public.website_leads where status = 'new')) into v;
  return v;
end $$;
