-- A company's own name, logo and colour in place of ours, for its team. Bills still come from us, because we are the seller.
create table public.tenant_looks (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 40 and name !~ '[[:cntrl:]<>"]'),
  colour text not null check (colour ~ '^#[0-9a-f]{6}$'),
  logo_path text,
  is_on boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (logo_path ~ ('^' || tenant_id || '/look/[0-9a-f-]{36}\.png$'))
);
create index tenant_looks_editor_idx on public.tenant_looks (updated_by);
create trigger tenant_looks_touch before update on public.tenant_looks for each row execute function app.touch_updated_at();
create trigger tenant_looks_lock_tenant before update on public.tenant_looks for each row execute function app.lock_tenant_id();

/* p_logo: null keeps the one there is, an empty text takes it away. Gives back the file that is no longer needed. */
create function public.save_look(p_tenant uuid, p_name text, p_colour text, p_logo text, p_on boolean) returns text language plpgsql security definer set search_path = '' as $$
declare v_old text; v_new text;
begin
  perform app.require(p_tenant, 'settings.manage');
  if not app.feature_access(p_tenant, 'white_label') then raise exception 'FEATURE_LOCKED:white_label' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 40 or p_name ~ '[[:cntrl:]<>"]' then raise exception 'LOOK_NAME'; end if;
  if lower(coalesce(p_colour, '')) !~ '^#[0-9a-f]{6}$' or p_logo <> '' and p_logo !~ ('^' || p_tenant || '/look/[0-9a-f-]{36}\.png$') then raise exception 'INVALID_LOOK'; end if;
  perform 1 from public.tenants where id = p_tenant for update;
  select logo_path into v_old from public.tenant_looks where tenant_id = p_tenant;
  v_new := case when p_logo is null then v_old else nullif(p_logo, '') end;
  insert into public.tenant_looks (tenant_id, name, colour, logo_path, is_on, updated_by) values (p_tenant, trim(p_name), lower(p_colour), v_new, coalesce(p_on, false), auth.uid())
    on conflict (tenant_id) do update set name = excluded.name, colour = excluded.colour, logo_path = excluded.logo_path, is_on = excluded.is_on, updated_by = excluded.updated_by;
  perform app.audit(p_tenant, 'look.saved', 'tenant', p_tenant::text, jsonb_build_object('name', trim(p_name), 'on', coalesce(p_on, false)));
  return case when v_old is distinct from v_new then v_old end;
end $$;
/* What people in the workspace see instead of our branding. Nothing when it's off or no longer in the plan. */
create function app.look(p_tenant uuid) returns public.tenant_looks language sql stable security definer set search_path = '' as $$
  select l from public.tenant_looks l where l.tenant_id = p_tenant and l.is_on and app.feature_access(p_tenant, 'white_label')
$$;
create function public.workspace_look(p_tenant uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', l.name, 'colour', l.colour, 'logo', l.logo_path) from app.look(p_tenant) l where l.tenant_id is not null and app.is_member(p_tenant)
$$;
/* The name on emails about one workspace. For our own sender. */
create function public.mail_name(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  select (app.look(t.id)).name from public.tenants t where t.slug = p_slug
$$;
create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
-- So an invitation carries the company's name as well.
select pg_temp.swap('app.new_invitation(uuid,text,uuid,boolean,uuid[],uuid)', array[['''token'', v_token,', '''token'', v_token, ''slug'', (select slug from public.tenants where id = p_tenant),']]);
drop function pg_temp.swap(text, text[]);

alter table public.tenant_looks enable row level security;
revoke all on public.tenant_looks from anon, authenticated;
grant all on public.tenant_looks to service_role;
grant select on public.tenant_looks to authenticated;
create policy tenant_looks_read on public.tenant_looks for select to authenticated using (app.can(tenant_id, 'settings.manage') or app.has_support_access(tenant_id));
revoke execute on function public.save_look(uuid, text, text, text, boolean), app.look(uuid), public.workspace_look(uuid), public.mail_name(text) from public, anon, authenticated;
grant execute on function public.save_look(uuid, text, text, text, boolean), app.look(uuid), public.workspace_look(uuid), public.mail_name(text) to service_role;
grant execute on function public.save_look(uuid, text, text, text, boolean), public.workspace_look(uuid) to authenticated;

update public.features set release_status = 'beta', description = 'Your own name, logo and colour in your team’s workspace and emails.' where key = 'white_label';
insert into public.help_articles (slug, section, title, summary, sort_order, body, is_published) values
('your-own-branding', 'guides', 'Use your own name, logo and colour', 'Show your branding to your team instead of ours, if your plan includes white labelling.', 30, 'If your plan includes white labelling, your team can work under your own name.

1. Open Settings, then Your own branding.
2. Type the name, choose a colour and add a logo.
3. Switch it on and save.

- Your team sees your name, logo and colour in the workspace, and your name on invitations and other emails.
- We adjust the colour a little when it would be hard to read.
- The sign-in page, the web address, and everything about billing stay under our name.
- If your plan no longer includes it, our branding comes back. Your settings are kept.', true)
on conflict (slug) do nothing;
