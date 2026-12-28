-- Every table has RLS. No policy means no access, which is the intent for server-only tables.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- Security definer to avoid plans <-> plan_versions policy recursion.
create function app.can_see_plan_version(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.platform_can('plans.view')
    or exists (select 1 from public.plans p where p.current_version_id = p_version and p.status = 'active' and p.visibility = 'public')
    or exists (select 1 from public.subscriptions s where p_version in (s.plan_version_id, s.scheduled_plan_version_id) and app.is_member(s.tenant_id))
$$;
create function app.can_see_plan(p_plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_versions v where v.plan_id = p_plan and app.can_see_plan_version(v.id))
$$;

-- identity
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid()) or (select app.platform_can('companies.view'))
  or exists (select 1 from public.tenant_memberships m where m.user_id = profiles.id and app.is_member(m.tenant_id)));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.platform_staff, public.platform_role_permissions to authenticated;
create policy platform_staff_read on public.platform_staff for select to authenticated using (user_id = (select auth.uid()) or (select app.platform_can('staff.manage')));
create policy platform_role_permissions_read on public.platform_role_permissions for select to authenticated
  using (role = (select s.role from public.platform_staff s where s.user_id = (select auth.uid())));

-- tenancy
grant select on public.tenants, public.roles, public.role_permissions, public.tenant_memberships, public.membership_brand_access,
  public.onboarding_tasks, public.audit_logs, public.support_access_grants to authenticated;
grant select (id, tenant_id, email, role_id, is_owner, brand_ids, status, expires_at, invited_by, created_at) on public.invitations to authenticated;
grant select, insert on public.brands, public.projects to authenticated;
grant update (name, description, website, primary_color, secondary_color, tone_of_voice, status) on public.brands to authenticated;
grant update (name, description, status, brand_id) on public.projects to authenticated;

create policy tenants_read on public.tenants for select to authenticated using (app.is_member(id) or (select app.platform_can('companies.view')));
create policy roles_read on public.roles for select to authenticated using (app.is_member(tenant_id));
create policy role_permissions_read on public.role_permissions for select to authenticated using (app.is_member(tenant_id));
create policy memberships_read on public.tenant_memberships for select to authenticated using (app.is_member(tenant_id) or user_id = (select auth.uid()) or (select app.platform_can('companies.view')));
create policy brand_access_read on public.membership_brand_access for select to authenticated using (app.is_member(tenant_id));
create policy onboarding_read on public.onboarding_tasks for select to authenticated using (app.is_member(tenant_id));
create policy invitations_read on public.invitations for select to authenticated using (app.can(tenant_id, 'team.view'));
create policy audit_read on public.audit_logs for select to authenticated using (
  (tenant_id is not null and app.can(tenant_id, 'audit.view')) or (select app.platform_can('audit.view')));
create policy support_grants_read on public.support_access_grants for select to authenticated using (user_id = (select auth.uid()) or app.can(tenant_id, 'audit.view'));

create policy brands_read on public.brands for select to authenticated using (app.can_access_brand(tenant_id, id) or app.has_support_access(tenant_id));
create policy brands_insert on public.brands for insert to authenticated with check (
  created_by = (select auth.uid()) and app.can(tenant_id, 'brands.create')
  and exists (select 1 from public.tenant_memberships m where m.tenant_id = brands.tenant_id and m.user_id = (select auth.uid()) and (m.is_owner or m.all_brands)));
create policy brands_update on public.brands for update to authenticated using (app.can(tenant_id, 'brands.edit', id)) with check (app.can(tenant_id, 'brands.edit', id));
create policy projects_read on public.projects for select to authenticated using (app.can_access_brand(tenant_id, brand_id) or app.has_support_access(tenant_id));
create policy projects_insert on public.projects for insert to authenticated with check (created_by = (select auth.uid()) and app.can(tenant_id, 'projects.create', brand_id));
create policy projects_update on public.projects for update to authenticated using (app.can(tenant_id, 'projects.edit', brand_id)) with check (app.can(tenant_id, 'projects.edit', brand_id));

-- catalogue
grant select on public.features, public.permissions to authenticated;
create policy features_read on public.features for select to authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
grant select on public.plans, public.plan_versions, public.plan_prices, public.plan_entitlements, public.addons, public.platform_settings to authenticated;
create policy plans_read on public.plans for select to authenticated using (app.can_see_plan(id));
create policy plan_versions_read on public.plan_versions for select to authenticated using (app.can_see_plan_version(id));
create policy plan_prices_read on public.plan_prices for select to authenticated using (app.can_see_plan_version(plan_version_id));
create policy plan_entitlements_read on public.plan_entitlements for select to authenticated using (app.can_see_plan_version(plan_version_id));
create policy addons_read on public.addons for select to authenticated using (true);
create policy settings_read on public.platform_settings for select to authenticated using (is_public or (select app.platform_can('settings.manage')));

-- billing (subscription status is visible to every member; money only with billing.view)
grant select on public.subscriptions, public.subscription_events, public.subscription_addons, public.orders, public.payments, public.invoices,
  public.coupons, public.usage_counters, public.usage_ledger, public.entitlement_overrides, public.tenant_provisioning_jobs,
  public.billing_webhook_events, public.website_leads to authenticated;
create policy subscriptions_read on public.subscriptions for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('companies.view')));
create policy subscription_events_read on public.subscription_events for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('companies.view')));
create policy subscription_addons_read on public.subscription_addons for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('companies.view')));
create policy orders_read on public.orders for select to authenticated using (user_id = (select auth.uid()) or app.can(tenant_id, 'billing.view') or (select app.platform_can('finance.view')));
create policy payments_read on public.payments for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy invoices_read on public.invoices for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('finance.view')));
create policy usage_counters_read on public.usage_counters for select to authenticated using (app.is_member(tenant_id) or (select app.platform_can('companies.view')));
create policy usage_ledger_read on public.usage_ledger for select to authenticated using (app.can(tenant_id, 'usage.view') or (select app.platform_can('companies.view')));
create policy overrides_read on public.entitlement_overrides for select to authenticated using ((select app.platform_can('companies.view')));
create policy coupons_all on public.coupons for select to authenticated using ((select app.platform_can('plans.view')));
create policy provisioning_read on public.tenant_provisioning_jobs for select to authenticated using ((select app.platform_can('provisioning.manage')));
create policy webhook_events_read on public.billing_webhook_events for select to authenticated using ((select app.platform_can('provisioning.manage')));
create policy leads_read on public.website_leads for select to authenticated using ((select app.platform_can('leads.view')));
grant update (status) on public.website_leads to authenticated;
create policy leads_update on public.website_leads for update to authenticated using ((select app.platform_can('leads.view'))) with check ((select app.platform_can('leads.view')));
grant insert, update on public.coupons, public.addons to authenticated;
create policy coupons_insert on public.coupons for insert to authenticated with check ((select app.platform_can('plans.manage')));
create policy coupons_update on public.coupons for update to authenticated using ((select app.platform_can('plans.manage'))) with check ((select app.platform_can('plans.manage')));
create policy addons_insert on public.addons for insert to authenticated with check ((select app.platform_can('plans.manage')));
create policy addons_update on public.addons for update to authenticated using ((select app.platform_can('plans.manage'))) with check ((select app.platform_can('plans.manage')));

-- ---------------------------------------------------------------- function grants: closed by default
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','app') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
-- Used inside RLS policies, so the calling role needs execute. They only ever answer for auth.uid().
grant execute on function app.platform_can(text), app.is_member(uuid), app.has_support_access(uuid), app.can_access_brand(uuid, uuid),
  app.can(uuid, text, uuid), app.decide(uuid, text, uuid), app.can_see_plan(uuid), app.can_see_plan_version(uuid) to authenticated;
grant execute on function public.get_public_catalog(), public.preview_invitation(text) to anon, authenticated;
grant execute on function public.authorize_action(uuid, text, uuid), public.get_entitlements(uuid),
  public.save_role(uuid, uuid, text, text[]), public.delete_role(uuid, uuid),
  public.invite_member(uuid, text, uuid, uuid[]), public.revoke_invitation(uuid), public.accept_invitation(text),
  public.update_member(uuid, uuid, uuid, text, uuid[]), public.update_company(uuid, jsonb, jsonb), public.request_upgrade(uuid, text),
  public.schedule_plan_change(uuid, uuid, text), public.clear_scheduled_change(uuid), public.set_cancel_at_period_end(uuid, boolean), public.cancel_addon(uuid),
  public.admin_save_plan(uuid, jsonb, jsonb, jsonb), public.admin_create_company(jsonb, text, uuid, text, text, bigint, timestamptz, text),
  public.admin_assign_subscription(uuid, uuid, text, text, bigint, timestamptz, text), public.admin_set_company_status(uuid, text, text),
  public.admin_set_override(uuid, text, boolean, boolean, bigint, timestamptz, text), public.admin_clear_override(uuid, text),
  public.admin_grant_support_access(uuid, text, int), public.admin_end_support_access(uuid), public.admin_retry_provisioning(uuid),
  public.admin_save_setting(text, jsonb), public.admin_set_release_status(text, text), public.admin_dashboard() to authenticated;
