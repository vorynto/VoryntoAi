-- Ending support access used to log an entry even when the caller had none open, so any signed-in user who knew
-- a company's id could add a line to its activity log. Now it only records access that really ended.
create or replace function public.admin_end_support_access(p_tenant uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.support_access_grants set revoked_at = now() where tenant_id = p_tenant and user_id = auth.uid() and revoked_at is null and expires_at > now();
  if not found then return; end if;
  perform app.audit(p_tenant, 'support_access.ended', 'tenant', p_tenant::text, '{}', 'platform_staff');
end $$;
