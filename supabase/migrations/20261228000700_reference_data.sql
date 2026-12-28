-- Catalogue every environment needs. Commercial plans and prices are NOT here: they are created in the Super Admin portal
-- (illustrative ones for development live in seed.sql).

insert into public.features (key, name, description, limit_type, unit, category, requires_feature, release_status, sort_order) values
  ('users',    'Team members', 'People who can sign in to the workspace, including pending invitations.', 'concurrent', 'users', 'workspace', null, 'available', 1),
  ('brands',   'Brands', 'Separate brand identities managed in one workspace.', 'concurrent', 'brands', 'workspace', null, 'available', 2),
  ('projects', 'Projects', 'Campaigns or initiatives grouped under a brand.', 'concurrent', 'projects', 'workspace', null, 'available', 3),
  ('module.command_center', 'AI Command Center', 'Give the orchestrator a goal and review its plan before anything runs.', 'boolean', '', 'module', null, 'in_development', 10),
  ('module.poster_design',  'AI Poster Design', 'On-brand posters and ad creatives with editable layers and exact text rendering.', 'boolean', '', 'module', null, 'in_development', 11),
  ('module.video_studio',   'AI Video Studio', 'Turn a brief into a storyboard, voiceover, subtitles and a rendered video.', 'boolean', '', 'module', null, 'in_development', 12),
  ('module.social',         'Social Media Management', 'Plan, approve and publish posts from one calendar through official platform APIs.', 'boolean', '', 'module', null, 'in_development', 13),
  ('module.meta_ads',       'Meta Ads Management', 'Campaign reporting and optimisation recommendations with budget guardrails.', 'boolean', '', 'module', null, 'in_development', 14),
  ('module.google_ads',     'Google Ads Management', 'Search-term analysis, ad copy and budget recommendations.', 'boolean', '', 'module', null, 'in_development', 15),
  ('module.seo',            'SEO, AEO and GEO', 'Technical audits, content gaps and structured-data recommendations.', 'boolean', '', 'module', null, 'in_development', 16),
  ('module.crm',            'Lead Management CRM', 'Capture, score, assign and follow up every lead in one pipeline.', 'boolean', '', 'module', null, 'in_development', 17),
  ('module.whatsapp',       'AI WhatsApp Chatbot', 'Answers from your knowledge base, with human handover when it is unsure.', 'boolean', '', 'module', null, 'in_development', 18),
  ('module.voice',          'AI Voice Calling', 'Inbound and consent-based outbound calls with transcripts and summaries.', 'boolean', '', 'module', null, 'in_development', 19),
  ('module.email',          'Email Marketing', 'Campaigns and follow-up sequences with unsubscribe handling built in.', 'boolean', '', 'module', null, 'in_development', 20),
  ('module.automation',     'Marketing Automation', 'Visual workflows that connect leads, messages, content and approvals.', 'boolean', '', 'module', null, 'in_development', 21),
  ('module.landing_pages',  'Landing Page Builder', 'Publish campaign pages and forms that feed the CRM.', 'boolean', '', 'module', null, 'in_development', 22),
  ('module.analytics',      'Advanced Analytics', 'Cross-channel reporting that separates measured from estimated numbers.', 'boolean', '', 'module', null, 'in_development', 23);
insert into public.features (key, name, description, limit_type, unit, category, requires_feature, sort_order) values
  ('poster_generations',     'Poster generations', '', 'monthly', 'posters', 'usage', 'module.poster_design', 30),
  ('image_generations',      'AI image generations', '', 'monthly', 'images', 'usage', 'module.poster_design', 31),
  ('video_generations',      'Video generations', '', 'monthly', 'videos', 'usage', 'module.video_studio', 32),
  ('video_render_minutes',   'Video rendering', '', 'monthly', 'minutes', 'usage', 'module.video_studio', 33),
  ('scheduled_posts',        'Scheduled posts', '', 'monthly', 'posts', 'usage', 'module.social', 34),
  ('leads',                  'New leads', '', 'monthly', 'leads', 'usage', 'module.crm', 35),
  ('whatsapp_conversations', 'WhatsApp conversations', '', 'monthly', 'conversations', 'usage', 'module.whatsapp', 36),
  ('calling_minutes',        'AI calling', '', 'monthly', 'minutes', 'usage', 'module.voice', 37),
  ('email_sends',            'Marketing emails', '', 'monthly', 'emails', 'usage', 'module.email', 38),
  ('automation_runs',        'Automation runs', '', 'monthly', 'runs', 'usage', 'module.automation', 39),
  ('ai_credits',             'AI credits', 'Text generation and analysis across every module.', 'monthly', 'credits', 'usage', null, 40),
  ('social_accounts',        'Social media accounts', '', 'concurrent', 'accounts', 'usage', 'module.social', 41),
  ('meta_ad_accounts',       'Meta Ads accounts', '', 'concurrent', 'accounts', 'usage', 'module.meta_ads', 42),
  ('google_ad_accounts',     'Google Ads accounts', '', 'concurrent', 'accounts', 'usage', 'module.google_ads', 43),
  ('whatsapp_numbers',       'WhatsApp numbers', '', 'concurrent', 'numbers', 'usage', 'module.whatsapp', 44),
  ('storage_mb',             'Media storage', '', 'storage', 'MB', 'usage', null, 45),
  ('controlled_autopilot',   'Controlled AI autopilot', 'Pre-approved actions run inside limits you set.', 'boolean', '', 'capability', null, 50),
  ('white_label',            'White labelling', '', 'boolean', '', 'capability', null, 51),
  ('priority_support',       'Priority support', '', 'boolean', '', 'capability', null, 52);

insert into public.permissions (key, module, description, feature_key, sort_order) values
  ('brands.create',   'Brands', 'Create brands', 'brands', 1),
  ('brands.edit',     'Brands', 'Edit and archive brands', 'brands', 2),
  ('projects.create', 'Projects', 'Create projects', 'projects', 3),
  ('projects.edit',   'Projects', 'Edit and archive projects', 'projects', 4),
  ('team.view',       'Team', 'See pending invitations', null, 5),
  ('team.invite',     'Team', 'Invite people', 'users', 6),
  ('team.manage',     'Team', 'Change roles and brand access, disable members', 'users', 7),
  ('roles.manage',    'Team', 'Create and edit roles', null, 8),
  ('billing.view',    'Billing', 'See subscription, invoices and payments', null, 9),
  ('billing.manage',  'Billing', 'Buy, change and cancel subscriptions', null, 10),
  ('usage.view',      'Billing', 'See the detailed usage history', null, 11),
  ('settings.manage', 'Workspace', 'Edit company details', null, 12),
  ('audit.view',      'Workspace', 'See the activity log', null, 13),
  ('integrations.manage', 'Workspace', 'Connect and disconnect accounts', null, 14),
  ('agents.execute',  'AI', 'Run AI agents', 'module.command_center', 15),
  ('approvals.decide','AI', 'Approve or reject AI actions', null, 16),
  ('creative.view',   'Creative', 'View designs and videos', 'module.poster_design', 20),
  ('creative.edit',   'Creative', 'Create and edit designs', 'module.poster_design', 21),
  ('video.edit',      'Creative', 'Create and edit videos', 'module.video_studio', 22),
  ('social.view',     'Social', 'View posts and calendar', 'module.social', 23),
  ('social.edit',     'Social', 'Draft and schedule posts', 'module.social', 24),
  ('social.publish',  'Social', 'Publish posts', 'module.social', 25),
  ('meta_ads.view',   'Advertising', 'View Meta Ads', 'module.meta_ads', 26),
  ('meta_ads.manage', 'Advertising', 'Change Meta Ads campaigns', 'module.meta_ads', 27),
  ('google_ads.view', 'Advertising', 'View Google Ads', 'module.google_ads', 28),
  ('google_ads.manage','Advertising', 'Change Google Ads campaigns', 'module.google_ads', 29),
  ('ad_budgets.manage','Advertising', 'Change advertising budgets', null, 30),
  ('seo.view',        'SEO', 'View SEO reports', 'module.seo', 31),
  ('seo.manage',      'SEO', 'Manage SEO projects', 'module.seo', 32),
  ('leads.view',      'CRM', 'View leads', 'module.crm', 33),
  ('leads.edit',      'CRM', 'Create and update leads', 'module.crm', 34),
  ('leads.export',    'CRM', 'Export leads', 'module.crm', 35),
  ('whatsapp.view',   'Conversations', 'Read WhatsApp conversations', 'module.whatsapp', 36),
  ('whatsapp.reply',  'Conversations', 'Reply on WhatsApp', 'module.whatsapp', 37),
  ('calls.view',      'Conversations', 'View calls and transcripts', 'module.voice', 38),
  ('calls.manage',    'Conversations', 'Configure AI calling', 'module.voice', 39),
  ('email.manage',    'Conversations', 'Create and send email campaigns', 'module.email', 40),
  ('automations.manage','Automation', 'Create and run workflows', 'module.automation', 41),
  ('landing_pages.manage','Automation', 'Create and publish landing pages', 'module.landing_pages', 42),
  ('analytics.view',  'Analytics', 'View analytics', 'module.analytics', 43),
  ('analytics.export','Analytics', 'Export reports', 'module.analytics', 44);

insert into public.role_templates (key, name, permissions, sort_order)
select 'company_admin', 'Company Administrator', array_agg(key), 1 from public.permissions
union all select 'marketing_manager', 'Digital Marketing Manager', array_agg(key), 2 from public.permissions
  where key not in ('billing.manage','billing.view','roles.manage','team.manage','settings.manage','audit.view')
union all select * from (values
  ('team_leader', 'Team Leader', array['projects.create','projects.edit','team.view','agents.execute','approvals.decide','creative.view','creative.edit','video.edit','social.view','social.edit','leads.view','analytics.view'], 3),
  ('graphic_designer', 'Graphic Designer', array['agents.execute','creative.view','creative.edit','social.view'], 4),
  ('video_editor', 'Video Editor', array['agents.execute','creative.view','video.edit','social.view'], 5),
  ('content_writer', 'Content Writer', array['agents.execute','creative.view','social.view','social.edit','seo.view'], 6),
  ('social_media_manager', 'Social Media Manager', array['agents.execute','creative.view','creative.edit','social.view','social.edit','social.publish','analytics.view'], 7),
  ('meta_ads_specialist', 'Meta Ads Specialist', array['agents.execute','creative.view','meta_ads.view','meta_ads.manage','analytics.view','leads.view'], 8),
  ('google_ads_specialist', 'Google Ads Specialist', array['agents.execute','google_ads.view','google_ads.manage','analytics.view','leads.view'], 9),
  ('seo_specialist', 'SEO Specialist', array['agents.execute','seo.view','seo.manage','analytics.view'], 10),
  ('sales_manager', 'Sales Manager', array['leads.view','leads.edit','leads.export','whatsapp.view','whatsapp.reply','calls.view','calls.manage','analytics.view'], 11),
  ('sales_executive', 'Sales Executive', array['leads.view','leads.edit','whatsapp.view','whatsapp.reply','calls.view'], 12),
  ('support_executive', 'Customer Support Executive', array['leads.view','whatsapp.view','whatsapp.reply','calls.view'], 13),
  ('finance_executive', 'Finance Executive', array['billing.view','billing.manage','usage.view','analytics.view'], 14),
  ('viewer', 'Client / Viewer', array['creative.view','social.view','meta_ads.view','google_ads.view','seo.view','analytics.view'], 15)
) v(key, name, permissions, sort_order);

insert into public.platform_role_permissions (role, permission)
select 'platform_admin', p from unnest(array['companies.view','companies.manage','companies.support_access','plans.view','plans.manage','finance.view','provisioning.manage','leads.view','audit.view','settings.manage']) p
union all select 'finance_admin', p from unnest(array['companies.view','plans.view','plans.manage','finance.view','provisioning.manage']) p
union all select 'content_admin', p from unnest(array['leads.view','settings.manage']) p
union all select 'support_executive', p from unnest(array['companies.view','companies.support_access','leads.view']) p
union all select 'ai_infra_admin', p from unnest(array['audit.view']) p;

insert into public.platform_settings (key, value, is_public) values
  ('branding', '{"product_name":"Vorynto AI","primary":"#14B8A6","secondary":"#0F3D56","support_email":"","sales_email":"","phone":"","announcement":""}', true),
  ('company',  '{"legal_name":"Vorynto Pvt. Ltd.","gstin":"","state":"Tamil Nadu","address":""}', false),
  ('billing',  '{"tax_rate_bps":1800,"grace_days":7,"invoice_prefix":"VAI"}', false);
