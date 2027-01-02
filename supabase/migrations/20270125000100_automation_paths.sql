-- Automations that take one of two paths.
-- Steps stay one flat list: split, the steps for "yes", otherwise, the steps for "no", merge. So everything that looks for a step still finds it inside a path.
create function app.after_step(p_steps jsonb, p_from int, p_type text) returns int language sql immutable set search_path = '' as $$
  select coalesce(min(o)::int, jsonb_array_length(p_steps)) from jsonb_array_elements(p_steps) with ordinality x(s, o) where o > p_from and s ->> 'type' = p_type
$$;
revoke execute on function app.after_step(jsonb, int, text) from public, anon, authenticated;
grant execute on function app.after_step(jsonb, int, text) to service_role;

create function pg_temp.swap(f text, pairs text[]) returns void language plpgsql as $$
declare v text := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
begin
  for i in 1 .. array_length(pairs, 1) loop
    if (length(v) - length(replace(v, pairs[i][1], ''))) / length(pairs[i][1]) <> 1 then raise exception '% is not as expected: %', f, pairs[i][1]; end if;
    v := replace(v, pairs[i][1], pairs[i][2]);
  end loop;
  execute v;
end $$;
-- Step numbers in messages count what people see, so the two markers aren't counted.
select pg_temp.swap('app.clean_steps(uuid,text,jsonb)', array[
  ['f text; op text; x text;', 'f text; op text; x text; v_in text; v_filled boolean;'],
  ['not between 1 and 20 then', 'not between 1 and 60 then'],
  ['    n := n + 1; k := coalesce(s ->> ''type'', '''');', '    k := coalesce(s ->> ''type'', '''');
    if k in (''otherwise'',''merge'') then
      if v_in is distinct from (case k when ''otherwise'' then ''split'' else ''otherwise'' end) then raise exception ''AUTOMATION_STEP:%:path'', greatest(n, 1); end if;
      if k = ''merge'' and not v_filled then raise exception ''AUTOMATION_STEP:%:path_empty'', n; end if;
      v_in := case k when ''otherwise'' then k end; v := v || jsonb_build_object(''type'', k); continue;
    end if;
    n := n + 1;
    if k = ''split'' then
      if v_in is not null then raise exception ''AUTOMATION_STEP:%:path'', n; end if;
      v_in := k; v_filled := false;
    else v_filled := true; end if;'],
  ['when ''only_if'' then', 'when ''only_if'', ''split'' then'],
  ['  if (v -> -1 ->> ''type'') in', '  if v_in is not null then raise exception ''AUTOMATION_STEP:%:path'', n; end if;
  if n > 20 then raise exception ''AUTOMATION_STEPS''; end if;
  if (v -> -1 ->> ''type'') in']]);
select pg_temp.swap('app.step_permission(text)', array[['when ''only_if'' then ''leads.view_all''', 'when ''only_if'' then ''leads.view_all'' when ''split'' then ''leads.view_all''']]);
select pg_temp.swap('app.do_step(public.automations,public.automation_versions,uuid,jsonb,uuid,integer,boolean)', array[
  ['    when ''wait'' then return', '    when ''split'' then return jsonb_build_object(''result'', ''ok'', ''path'', case when app.lead_matches(l, s) then ''yes'' else ''no'' end);
    when ''wait'' then return']]);
select pg_temp.swap('app.advance_run(uuid)', array[
  ['    s := v.steps -> n; n := n + 1;', '    s := v.steps -> n; n := n + 1;
    if s ->> ''type'' = ''otherwise'' then n := app.after_step(v.steps, n, ''merge''); continue; end if;
    if s ->> ''type'' = ''merge'' then continue; end if;'],
  ['    v_end := case o ->> ''result''', '    if o ->> ''path'' = ''no'' then n := app.after_step(v.steps, n, ''otherwise''); end if;
    v_end := case o ->> ''result''']]);
select pg_temp.swap('public.test_automation(uuid,uuid)', array[
  ['for s in select value from jsonb_array_elements(a.steps) loop
    n := n + 1;', 'while n < jsonb_array_length(a.steps) loop
    s := a.steps -> n; n := n + 1;
    if s ->> ''type'' = ''otherwise'' then n := app.after_step(a.steps, n, ''merge''); continue; end if;
    if s ->> ''type'' = ''merge'' then continue; end if;'],
  ['exit when o ->> ''result''', 'if o ->> ''path'' = ''no'' then n := app.after_step(a.steps, n, ''otherwise''); end if; exit when o ->> ''result''']]);
select pg_temp.swap('app.check_email_steps(public.automations)', array[
  ['n := n + 1; continue when', 'continue when s ->> ''type'' in (''otherwise'',''merge''); n := n + 1; continue when']]);
drop function pg_temp.swap(text, text[]);

update public.help_articles set body = body || '

## Two paths

Choose Take one of two paths to do different things for different leads, such as calling ad leads in 15 minutes and everyone else the next day. Each lead follows one path, and then carries on with the steps below it. A path can''t hold another pair of paths.' where slug = 'automate-follow-ups';
