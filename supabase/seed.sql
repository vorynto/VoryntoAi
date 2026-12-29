-- DEVELOPMENT ONLY. Illustrative plans, prices and add-ons. Not commercial offers.
do $$
declare r record; v_plan uuid; v_ver uuid;
begin
  for r in select * from (values
    ('starter', 'Starter', 'For a single brand getting its marketing in order.', false, false, 14, 1, 299900, 2879000,
      array['module.command_center','module.poster_design','module.video_studio','module.social','module.meta_ads','module.crm'],
      '{"users":3,"brands":1,"projects":5,"social_accounts":3,"meta_ad_accounts":1,"poster_generations":30,"image_generations":30,"video_generations":5,"video_render_minutes":10,"scheduled_posts":30,"leads":500,"ai_credits":1000,"storage_mb":5120}'::jsonb),
    ('growth', 'Growth', 'For growing teams running several channels at once.', true, false, 14, 2, 999900, 9599000,
      array['module.command_center','module.poster_design','module.video_studio','module.social','module.meta_ads','module.google_ads','module.seo','module.crm','module.whatsapp','module.automation','module.analytics'],
      '{"users":10,"brands":3,"projects":25,"social_accounts":10,"meta_ad_accounts":3,"google_ad_accounts":3,"whatsapp_numbers":1,"whatsapp_conversations":1000,"poster_generations":100,"image_generations":100,"video_generations":20,"video_render_minutes":60,"scheduled_posts":150,"leads":2500,"automation_runs":2000,"ai_credits":5000,"storage_mb":25600}'),
    ('professional', 'Professional', 'For agencies and multi-brand companies.', false, false, 0, 3, 2499900, 23999000,
      array['module.command_center','module.poster_design','module.video_studio','module.social','module.meta_ads','module.google_ads','module.seo','module.crm','module.whatsapp','module.email','module.automation','module.landing_pages','module.analytics','controlled_autopilot'],
      '{"users":25,"brands":10,"projects":100,"social_accounts":30,"meta_ad_accounts":10,"google_ad_accounts":10,"whatsapp_numbers":3,"whatsapp_conversations":5000,"poster_generations":300,"image_generations":300,"video_generations":60,"video_render_minutes":240,"scheduled_posts":500,"leads":10000,"email_sends":50000,"automation_runs":20000,"ai_credits":20000,"storage_mb":102400,"landing_pages":25}')
  ) v(code, name, description, rec, contact, trial, ord, monthly, annual, modules, limits) loop
    insert into public.plans (code, name, description, is_recommended, is_contact_sales, trial_days, display_order)
      values (r.code, r.name, r.description, r.rec, r.contact, r.trial, r.ord) returning id into v_plan;
    insert into public.plan_versions (plan_id, version) values (v_plan, 1) returning id into v_ver;
    insert into public.plan_prices values (v_ver, 'monthly', 'INR', r.monthly), (v_ver, 'annual', 'INR', r.annual);
    insert into public.plan_entitlements (plan_version_id, feature_key) select v_ver, unnest(r.modules);
    insert into public.plan_entitlements (plan_version_id, feature_key, limit_value) select v_ver, key, value::bigint from jsonb_each_text(r.limits);
    update public.plans set current_version_id = v_ver where id = v_plan;
  end loop;
  insert into public.plans (code, name, description, is_contact_sales, display_order)
    values ('enterprise', 'Enterprise', 'Custom limits, white labelling and dedicated support.', true, 4) returning id into v_plan;
  insert into public.plan_versions (plan_id, version) values (v_plan, 1) returning id into v_ver;
  insert into public.plan_entitlements (plan_version_id, feature_key, is_unlimited) select v_ver, key, limit_type <> 'boolean' from public.features;
  update public.plans set current_version_id = v_ver where id = v_plan;
end $$;

insert into public.addons (code, name, description, feature_key, units, billing, amount_minor, display_order) values
  ('extra_user',      'Extra team member', 'One more seat, billed with your plan.', 'users', 1, 'recurring', 39900, 1),
  ('extra_brand',     'Extra brand', 'One more brand, billed with your plan.', 'brands', 1, 'recurring', 99900, 2),
  ('poster_pack_50',  '50 poster pack', 'Use before your monthly quota resets.', 'poster_generations', 50, 'one_time', 49900, 3),
  ('video_pack_10',   '10 video pack', 'Use before your monthly quota resets.', 'video_generations', 10, 'one_time', 79900, 4),
  ('landing_pages',   'Landing Page Builder', 'Adds the module. Published pages are sold separately.', 'module.landing_pages', 1, 'recurring', 149900, 5),
  ('landing_pages_5', '5 published landing pages', 'Five more pages live at the same time.', 'landing_pages', 5, 'recurring', 49900, 8),
  ('voice_module',    'AI Voice Calling', 'Adds the module. Calling minutes are sold separately.', 'module.voice', 1, 'recurring', 199900, 6),
  ('voice_minutes_100', '100 calling minutes', 'Use before your monthly quota resets.', 'calling_minutes', 100, 'one_time', 69900, 7);
insert into public.coupons (code, percent_off, max_redemptions) values ('LAUNCH20', 20, 100);
