# Database schema

The source of truth is `supabase/migrations`. Every `public` table has row level security on. Money is stored in minor units (paise).

```mermaid
erDiagram
  profiles ||--o{ tenant_memberships : joins
  tenants ||--o{ tenant_memberships : has
  tenants ||--o{ roles : defines
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : in
  tenant_memberships ||--o{ membership_brand_access : limited_to
  tenants ||--o{ brands : owns
  brands ||--o{ projects : contains
  tenants ||--o{ invitations : sends
  plans ||--o{ plan_versions : versioned_as
  plan_versions ||--o{ plan_prices : priced_by
  plan_versions ||--o{ plan_entitlements : includes
  features ||--o{ plan_entitlements : limited_in
  tenants ||--|| subscriptions : has
  plan_versions ||--o{ subscriptions : sold_as
  features ||--o{ addons : extended_by
  tenants ||--o{ subscription_addons : buys
  tenants ||--o{ entitlement_overrides : adjusted_by
  tenants ||--o{ usage_counters : counts
  tenants ||--o{ usage_reservations : holds
  profiles ||--o{ orders : places
  orders ||--o{ payments : settled_by
  orders ||--o| invoices : documented_by
  orders ||--o| tenant_provisioning_jobs : fulfilled_by
  profiles ||--o| platform_staff : may_be
  platform_staff ||--o{ support_access_grants : opens
```

## Tables

| Group | Tables |
|---|---|
| Identity | `profiles`, `platform_staff`, `platform_role_permissions`, `consent_records` |
| Tenancy | `tenants`, `tenant_looks` (a company’s own branding), `tenant_memberships`, `roles`, `role_permissions`, `permissions`, `role_templates`, `invitations`, `membership_brand_access`, `support_access_grants`, `onboarding_tasks` |
| Work | `brands`, `projects`, `brand_assets`, `designs`, `design_versions`, `approvals` |
| WhatsApp | `whatsapp_numbers` (practice or real), `whatsapp_chats`, `whatsapp_messages`, `whatsapp_quick_replies`, `whatsapp_templates`. Messages marked `queued` are the outbox. Replies are written by `whatsapp.reply` jobs in `ai_jobs` |
| Documents and lead scores | `knowledge_documents`, `document_parts` (what was found, waiting for a person), `lead_scores` (kept by triggers, renewed daily by `run_lead_scores`) |
| Command Center | `knowledge_facts`, `commands`, `command_steps`. Plans are made by `command.plan` jobs in `ai_jobs` |
| Media library | `media_folders`, and the files in `brand_assets` |
| Videos | `videos` (the scenes), `video_renders` (one row for each finished file). Made by `video.write` and `video.render` jobs in `ai_jobs` |
| Social | `social_channels`, `social_posts`, `social_post_versions`, `social_deliveries` (one row per channel; `state` says where automatic posting stands), `social_accounts` (practice or a real Page; no tokens). `autopilots` (one for each brand), `post_plans` and `post_plan_items` hold month plans, made by `post.plan` jobs in `ai_jobs` |
| AI | `ai_jobs`, `ai_runs`, `ai_providers`, `ai_workers`, `tenant_ai_settings` |
| Catalogue | `features`, `plans`, `plan_versions`, `plan_prices`, `plan_entitlements`, `addons`, `coupons` |
| Subscription | `subscriptions`, `subscription_addons`, `subscription_events`, `entitlement_overrides` |
| Usage | `usage_counters`, `usage_reservations`, `usage_ledger` |
| Commerce | `orders`, `payments`, `invoices`, `coupon_redemptions`, `billing_webhook_events`, `tenant_provisioning_jobs` |
| Automatic renewals | `autopay_mandates` (what the customer approved), `autopay_charges`. The gateway's references to a card or UPI can't be read by signed-in users |
| Leads | `leads`, `lead_stages`, `lead_activities`, `lead_forms`, `lead_rotation`, `lead_rules`, `lead_rule_people`, `lead_sources`, `lead_receipts`, `lead_fetches` (ids of Meta leads still to be read; server only) |
| Website | `site_docs`, `site_doc_versions`, `site_files`, `site_redirects`. No tenant: readable by website staff, and by visitors only through `get_site` and `get_site_doc` |
| Support | `support_tickets`, `support_messages`, `support_files`, `help_articles`, `help_questions` |
| Advice | `playbook_items` (written by staff, no company data) |
| Tasks | `tasks`, `task_activities`, `task_steps`, `task_files` (private bucket `task-files`) |
| Notifications | `notifications`, `notification_settings`, `push_devices`, `push_messages`, `ad_looks` |
| Automation | `automations`, `automation_versions`, `automation_runs`, `webhooks`, `webhook_deliveries`. The signing key in `webhooks` can't be read by signed-in users |
| Email marketing | `email_senders`, `email_contacts`, `email_blocks`, `emails`, `email_messages`. The unsubscribe token in `email_messages` can't be read by signed-in users |
| Advertising | `ad_plans`. Results are in `ad_spend` |
| Phone calls | `voice_assistants`, `voice_calls`, `voice_lines`, `voice_blocks`, `voice_stops` |
| Analytics | `ad_spend` |
| Website checks | `sites`, `site_checks`, `site_pages`, `site_issues`, `site_issue_marks` |
| Calendar | `calendar_entries` |
| Landing pages | `landing_pages`, `landing_page_versions`, `landing_page_days`, `page_domains`, `page_reports` (staff only) |
| Platform | `platform_settings`, `audit_logs`, `email_outbox`, `website_leads`, `app.rate_limits`, `app.invoice_counters` |

## Rules the schema holds

- A tenant has at most one subscription row. Its history is in `subscription_events`.
- Payment, webhook and order ids are unique, so a repeated delivery cannot create a second record.
- `usage_ledger` and `audit_logs` cannot be edited or deleted through the API.
- `tenant_id` is on every tenant-owned row, and brand and project links include it, so a row cannot point into another tenant.

- `social_post_versions` cannot be edited. Content is locked once any channel is posted.
- `landing_pages.draft` is rebuilt field by field on every save. Visitors read `landing_page_versions` only, through the server. `landing_page_days` holds totals, never visitors.
- `appointments.token` opens the customer's page. Signed-in people can't read that column, so ask for columns by name. Free times come from `booking_pages.hours`, `booking_hosts`, `booking_days_off` and booked appointments of the same person.
- `lead_activities` has no way to be edited, and goes only when its lead is deleted. Each company has exactly one won and one lost stage.
- `design_versions` cannot be edited. A download always comes from `designs.approved_version_id`.
- Pictures are in the private `brand-assets` storage bucket, videos, sounds and PDFs in `brand-media`. All count against the storage limit from the moment an upload starts.
- A video, sound or PDF stays `uploading` until the server has checked it. Unfinished ones are removed after a day.
- A finished video is in `brand-media` and its cover in `brand-assets`, at the same path. Replaced, archived and failed ones are removed after an hour by the lifecycle job, which then sets `file_gone`.
- Posters and landing pages can use only photos and logos.

## Changing it

Add a new timestamped file in `supabase/migrations`; never edit one that has been deployed. Then run `pnpm db:reset`, `pnpm test:db` and `pnpm db:types`, and commit the generated types.

Tables for ad accounts, agents and phone numbers arrive with those modules. Empty tables would only suggest features that do not exist.
