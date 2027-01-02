# API contracts

## HTTP

| Route | Caller | Answers |
|---|---|---|
| `POST /api/webhooks/{provider}` | Gateway, signed | 200 done or already done, 401 bad signature, 404 provider not in use, 500 send again |
| `GET /api/orders/{id}/status` | The buyer | Order status, and where to go next |
| `POST /api/cron/lifecycle` | Scheduler, `Authorization: Bearer CRON_SECRET` | Counts of what changed |
| `GET /api/assets/{id}` | Someone with access to the brand | A logo or photo |
| `GET /api/designs/preview/{version}` | Someone with access to the brand | A small picture, `?size=large` for a bigger one |
| `POST /api/designs/render` | Someone with access to the brand | `{ design, document }` in, preview and layout checks out |
| `GET /api/designs/{id}/status` | Someone with access to the brand | Whether the designs are ready |
| `GET /api/designs/{id}/file/{png,jpeg,webp,svg,pdf}` | Someone with access to the brand | The approved version at full size, 403 if none is approved |
| `GET /api/tasks/files/{id}` | Someone who can open the task | A file from a task. Pictures open, everything else downloads |
| `GET /api/leads/export?workspace={slug}&brand={id}` | Someone who may export leads | CSV of the leads they can see. Recorded in the activity log |
| `/files/sign/…`, `/files/upload` | Anyone with the signed address | Passed on to private storage, uploads in pieces of 6 MB. Supabase checks the signature |
| `GET /api/videos/{id}/status` | Someone who may view that video | Whether it is being written or made |
| `POST /api/videos/scene` | Someone who may view that video | One scene as SVG, for the editor. Nothing is saved |
| `GET /api/videos/{id}/file/{render}` | Someone who may view that video | Sends the browser to the finished file. `?cover=1` gives its picture |
| `GET /api/videos/{id}/download/{video or subtitles}` | Someone who may view that video | The approved file only. Recorded in the activity log |
| `GET /api/ads/{id}/csv` | Someone who may view that plan | CSV for Google Ads Editor, approved Google plans only |
| `GET /api/ads/{id}/status` | Someone who may view that plan | Whether AI is still writing |
| `GET /f/{token}` | Anyone with the link | A company’s enquiry form |
| `GET /api/analytics/export` | Signed in, with permission to export reports | The marketing report as CSV |
| `GET /api/notifications?workspace={slug}` | Signed in | How many of your notifications are unread. With `open={id}`, marks one read and goes to what it is about. With `list=1`, the latest hundred in words, for the phone app |
| `/mobile/…` | The phone app, with its build number and the person’s sign-in | Passed on to sign-in and the database, for a fixed list of calls. 426 when the app is too old. See [PHONE_APP.md](PHONE_APP.md) |
| `GET /p/{address}` | Anyone | A company’s published landing page |
| `GET /p/{address}/image/{id}` | Anyone, while the page is live | A picture on that page, or the brand’s logo |
| `POST /p/{address}/event?kind=view` or `click` | Anyone, 300 an hour per connection | Adds to the page’s daily totals |
| `GET /api/health` | Monitoring | 200 when database and sign-in respond |

## Database functions

Call them through Supabase RPC. Exact types are in `apps/web/src/lib/database.types.ts`. A test fails if this list grows without being reviewed.

| Who | Functions |
|---|---|
| Anyone | `get_public_catalog`, `preview_invitation` |
| Company user | `authorize_action`, `get_entitlements`, `save_role`, `delete_role`, `invite_member`, `revoke_invitation`, `accept_invitation`, `update_member`, `update_company`, `request_upgrade`, `ask_help`, `save_lead_rule`, `move_lead_rule`, `delete_lead_rule`, `test_lead_rules`, `add_task_file`, `delete_task_file`, `task_people`, `save_booking_page`, `delete_booking_page`, `add_days_off`, `delete_days_off`, `create_appointment`, `move_appointment`, `cancel_appointment`, `finish_appointment`, `rate_help`, `repeat_site_check`, `set_email_use`, `save_webhook`, `delete_webhook`, `webhook_secret`, `test_webhook`, `save_email_sender`, `add_email_contacts`, `add_leads_to_emails`, `change_email_contact`, `save_email`, `request_email_approval`, `send_test_email`, `schedule_email`, `control_email`, `email_groups`, `email_totals`, `email_sending_ready`, `link_help_ticket`, `save_voice_assistant`, `start_practice_call`, `speak_as_caller`, `hang_up`, `delete_practice_call`, `stop_all_calls`, `block_number`, `unblock_number`, `save_video`, `make_video`, `cancel_video_work`, `submit_video`, `export_video`, `archive_video`, `save_task`, `set_task_status`, `comment_on_task`, `delete_task`, `mark_notifications_read`, `save_notification_settings`, `save_automation`, `turn_on_automation`, `turn_off_automation`, `restore_automation`, `delete_automation`, `test_automation`, `schedule_plan_change`, `clear_scheduled_change`, `set_cancel_at_period_end`, `cancel_addon`, `request_poster`, `cancel_poster`, `save_design_version`, `choose_design_version`, `submit_design`, `decide_approval`, `archive_design`, `make_poster_size`, `export_design`, `request_post_plan`, `save_plan_post`, `skip_plan_post`, `approve_post_plan`, `cancel_post_plan`, `request_post`, `cancel_post`, `save_post`, `schedule_post`, `submit_post`, `record_delivery`, `archive_post`, `export_post_picture`, `set_ai_settings`, `get_ai_status`, `create_lead`, `update_lead`, `move_lead`, `assign_lead`, `log_lead_activity`, `set_lead_follow_up`, `delete_lead`, `import_leads`, `export_leads`, `save_lead_stages`, `set_lead_rotation`, `save_lead_form`, `lead_report`, `create_landing_page`, `save_landing_page`, `publish_landing_page`, `unpublish_landing_page`, `restore_landing_page`, `delete_landing_page`, `marketing_report`, `export_marketing_report`, `save_ad_spend`, `delete_ad_spend` |
| Platform staff | `admin_*` |
| Server only | `get_booking_page`, `book_appointment`, `get_visit`, `change_visit`, `run_appointment_reminders`, `email_feedback`, `run_site_checks`, `claim_webhook`, `finish_webhook`, `run_automations`, `run_task_reminders`, `quote_order`, `create_order`, `attach_provider_order`, `record_payment`, `record_payment_failure`, `complete_free_order`, `run_provisioning`, `start_trial`, `run_subscription_lifecycle`, `reserve_usage`, `consume_usage`, `release_usage`, `check_rate_limit`, `record_consent`, `ai_worker_heartbeat`, `claim_ai_job`, `complete_poster_job`, `complete_post_job`, `run_post_reminders`, `fail_ai_job`, `record_ai_run`, `get_lead_form`, `submit_lead_form`, `run_lead_reminders`, `get_landing_page`, `landing_page_asset`, `count_landing_event`, `submit_landing_page` |

Business errors are upper-case codes such as `LIMIT_REACHED:brands`. `apps/web/src/lib/errors.ts` turns them into sentences.

A function argument without a SQL default must be sent, even as `null`. Leaving it out makes the function look missing.
