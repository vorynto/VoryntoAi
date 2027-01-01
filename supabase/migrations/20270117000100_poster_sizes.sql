-- One poster in other sizes. Each size is a design of its own, with its own approval, tied to the original.

alter table public.designs
  add column size_of uuid,            -- the original, when this is the same poster in another size
  add column size_version_id uuid,    -- the version of the original it was last made from
  add constraint designs_size_of_fkey foreign key (tenant_id, size_of) references public.designs (tenant_id, id) on delete set null (size_of),
  add constraint designs_not_own_size check (size_of <> id);
create unique index designs_one_per_size on public.designs (tenant_id, size_of, format) where status <> 'archived';

/* Uses no allowance: nothing new is designed and no model is called. One of each size, so it can't stand in for making posters. */
create function public.make_poster_size(p_design uuid, p_version uuid, p_format text, p_name text, p_document jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.designs := app.edit_design(p_design); s public.designs; v uuid;
begin
  if not app.feature_access(d.tenant_id, 'module.poster_design') then raise exception 'FEATURE_LOCKED:module.poster_design' using errcode = '42501'; end if;
  if d.current_version_id is null or d.status in ('generating','archived') then raise exception 'DESIGN_BUSY'; end if;
  if d.current_version_id is distinct from p_version then raise exception 'EDIT_CONFLICT'; end if;
  if d.size_of is not null or p_format is null or p_format = d.format then raise exception 'INVALID_SIZE'; end if;
  select * into s from public.designs where tenant_id = d.tenant_id and size_of = d.id and format = p_format and status <> 'archived' for update;
  if not found then
    insert into public.designs (tenant_id, brand_id, name, brief, format, status, size_of, created_by)
      values (d.tenant_id, d.brand_id, left(p_name, 160), d.brief, p_format, 'draft', d.id, auth.uid()) returning * into s;
  elsif s.status = 'generating' then raise exception 'DESIGN_BUSY';
  elsif (select count(*) from public.design_versions where design_id = s.id) >= 200 then raise exception 'TOO_MANY_VERSIONS'; end if;
  v := app.add_design_version(s, p_document, 'From the original', '', null);
  perform app.withdraw_approval(s.id);
  -- An approved file of this size stays available until the new version is approved.
  update public.designs set current_version_id = v, size_version_id = p_version, status = 'draft', failure = null where id = s.id;
  perform app.audit(d.tenant_id, 'design.size_made', 'design', s.id::text, jsonb_build_object('name', s.name, 'format', p_format, 'original', d.id));
  return s.id;
end $$;
revoke execute on function public.make_poster_size(uuid, uuid, text, text, jsonb) from public, anon;
grant execute on function public.make_poster_size(uuid, uuid, text, text, jsonb) to authenticated, service_role;

-- Changed from the analytics version: a poster counts once, however many sizes it has.
create or replace function app.report_totals(p_tenant uuid, p_brands uuid[], p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select p_from::timestamp at time zone 'Asia/Kolkata' a, (p_to + 1)::timestamp at time zone 'Asia/Kolkata' b),
  won as (select l.value_minor from public.leads l join public.lead_stages s on s.id = l.stage_id and s.kind = 'won', t where l.tenant_id = p_tenant and l.brand_id = any (p_brands) and l.stage_changed_at >= t.a and l.stage_changed_at < t.b),
  sp as (select * from app.spend_between(p_tenant, p_brands, p_from, p_to)),
  pg as (select coalesce(sum(d.views), 0) v, coalesce(sum(d.clicks), 0) c, coalesce(sum(d.enquiries), 0) e from public.landing_page_days d join public.landing_pages p on p.id = d.page_id
         where d.tenant_id = p_tenant and p.brand_id = any (p_brands) and d.day between p_from and p_to)
  select jsonb_build_object(
    'leads', (select count(*) from public.leads l, t where l.tenant_id = p_tenant and l.brand_id = any (p_brands) and l.created_at >= t.a and l.created_at < t.b),
    'won', (select count(*) from won), 'won_value', (select coalesce(sum(value_minor), 0) from won), 'won_without_value', (select count(*) from won where value_minor is null),
    'spend', (select coalesce(round(sum(amount)), 0) from sp), 'spend_entries', (select count(*) from sp), 'spend_estimated', (select coalesce(bool_or(estimated), false) from sp),
    'views', pg.v, 'clicks', pg.c, 'enquiries', pg.e,
    'posts', (select count(*) from public.social_deliveries d join public.social_posts p on p.id = d.post_id, t where d.tenant_id = p_tenant and p.brand_id = any (p_brands) and d.status = 'posted' and d.settled_at >= t.a and d.settled_at < t.b),
    'posters', (select count(*) from public.designs d, t where d.tenant_id = p_tenant and d.brand_id = any (p_brands) and d.current_version_id is not null and d.size_of is null and d.created_at >= t.a and d.created_at < t.b))
  from pg
$$;

-- Only where nobody has edited it.
update public.help_articles set version = version + 1, body = body || $a$

## Use it in other sizes

Open the poster and find Other sizes. Tick the ones you need, such as a story or a Facebook post, and press Make these sizes. The words, pictures and colours carry over, and everything is placed afresh for the new shape. It doesn’t use your poster allowance.

Look at each size and send it for approval, like any poster. If you change the original later, open it and press Make it again next to a size. Changes made only in that size stay in its history.$a$ where slug = 'make-a-poster' and version = 1;
