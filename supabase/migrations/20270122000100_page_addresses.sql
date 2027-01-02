-- The website's built-in pages moved to the addresses in the supplied design. A page made in Super Admin can't take one of them.
do $do$
declare f text := 'public.admin_save_site_doc(uuid, integer, text, text, jsonb)'; v text; a text := '''verify-email'']'; b text := '''verify-email'', ''acceptable-use-policy'', ''add-ons'', ''ai-agents'', ''book-a-demo'', ''case-studies'', ''cookie-policy'', ''data-security'', ''enterprise-sales'', ''frequently-asked-questions'', ''help-center'', ''industry'', ''industry-solutions'', ''integrations'', ''onboarding'', ''payment-failure'', ''payment-success'', ''plan-comparison'', ''platform-overview'', ''privacy-policy'', ''product-demo'', ''refund-and-cancellation-policy'', ''service'', ''system-status'', ''terms-and-conditions'']';
begin
  v := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then raise exception 'admin_save_site_doc has changed'; end if;
  execute replace(v, a, b);
end $do$;
