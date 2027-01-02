import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addBrand, addMember, as, buy, company, feature, newUser, one, pool, sql, staff } from "./helpers";

afterAll(() => pool.end());

const ONE_SCENE = '{"v":1,"scenes":[{"id":"s1","media":null,"start":0,"sound":false,"seconds":4,"heading":"Private words","text":"","say":"","look":"lower","move":"in"}],"end":null,"logo":true,"join":"fade","subtitles":false,"music":null,"level":60,"voice":null}';
const NO_WORDS = '{"headlines":[],"texts":[],"keywords":[],"negatives":[]}';
describe("tenant isolation", () => {
  let a: Awaited<ReturnType<typeof company>>, b: Awaited<ReturnType<typeof company>>, brandB: string, taskStepB: string, ruleB: string, taskFileB: string, reportB: string, sourceB: string, pageTestB: string, videoB: string, renderB: string, voiceB: string, helpB: string, planB: string, planItemB: string, emailB: string, hookB: string, contactB: string, callB: string, blockB: string, designB: string, postB: string, leadB: string, formB: string, pageB: string, pageVersionB: string, taskB: string, autoB: string, ticketB: string, siteB: string, checkB: string, entryB: string, strategyB: string, folderB: string, fileB: string, factB: string, commandB: string, stepB: string, chatB: string, waB: string, adB: string;
  beforeAll(async () => {
    [a, b] = await Promise.all([company("growth"), company("growth")]);
    brandB = await addBrand(b.owner.id, b.tenant);
    await as(b.owner.id, (q) => q("insert into projects (tenant_id, brand_id, name) values ($1,$2,'P')", [b.tenant, brandB]));
    await sql("select reserve_usage($1,'poster_generations',1,'iso')", [b.tenant]);
    // A row in every poster and AI table, so the sweep below has something to leak.
    const asset = await one("insert into brand_assets (tenant_id,brand_id,kind,name,mime,bytes,width,height) values ($1,$2,'logo','l','image/png',10,1,1) returning id", [b.tenant, brandB]);
    const [d] = await as(b.owner.id, (q) => q("select request_poster($1,$2,null,'Iso','{\"message\":\"Private brief\"}','instagram_square','iso-poster-1') id", [b.tenant, brandB]));
    await sql("update ai_jobs set status='succeeded' where tenant_id=$1", [b.tenant]);
    const v = await one("insert into design_versions (tenant_id,design_id,number,document,asset_ids) values ($1,$2,1,'{}',array[$3::uuid]) returning id", [b.tenant, d!.id, asset]);
    await sql("update designs set current_version_id=$2, status='draft' where id=$1", [d!.id, v]);
    await as(b.owner.id, (q) => q("select submit_design($1,$2,'')", [d!.id, v]));
    await as(b.owner.id, (q) => q("select set_ai_settings($1,true)", [b.tenant]));
    await sql("select record_ai_run($1,null,'graphic_designer','poster.copy','local','m','succeeded',null,1,1,1)", [b.tenant]);
    designB = d!.id;
    postB = (await as(b.owner.id, (q) => q("select request_post($1,$2,null,'Iso','{}','{facebook}','{\"facebook\":\"Private caption\"}',null,null,null,'iso-post-1') id", [b.tenant, brandB])))[0]!.id;
    await sql("insert into social_deliveries (tenant_id,post_id,channel) values ($1,$2,'facebook')", [b.tenant, postB]);
    leadB = (await as(b.owner.id, (q) => q("select create_lead($1,$2,'{\"name\":\"Private person\",\"phone\":\"9840012345\"}','phone','unknown','',null)->>'id' id", [b.tenant, brandB])))[0]!.id;
    formB = (await as(b.owner.id, (q) => q("select save_lead_form($1,null,$2,'Iso','','{}','',null,true) id", [b.tenant, brandB])))[0]!.id;
    await as(b.owner.id, (q) => q("select set_lead_rotation($1,$2)", [b.tenant, [b.owner.id]]));
    // This plan has no landing pages, so staff grant them to both companies.
    for (const t of [a.tenant, b.tenant]) await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, reason) values ($1,'module.landing_pages',true,false,'Isolation test'), ($1,'landing_pages',true,true,'Isolation test')", [t]);
    pageB = (await as(b.owner.id, (q) => q("select create_landing_page($1,$2,'Private page',$3,'{\"sections\":[{\"type\":\"hero\",\"heading\":\"Private\"}]}') id", [b.tenant, brandB, `iso-${brandB.slice(0, 8)}`])))[0]!.id;
    await as(b.owner.id, (q) => q("select publish_landing_page($1,1,false)", [pageB])); pageVersionB = await one("select published_version_id from landing_pages where id=$1", [pageB]);
    await sql("select count_landing_event(slug,'view') from landing_pages where id=$1", [pageB]);
    taskB = (await as(b.owner.id, (q) => q("select save_task($1,null,0,$2,'Private task','','normal',current_date,'none',$3,null) id", [b.tenant, brandB, b.owner.id])))[0]!.id;
    autoB = (await as(b.owner.id, (q) => q("select save_automation($1,null,0,'Private rule',$2,'lead_created','{}','[{\"type\":\"note\",\"text\":\"x\"}]') id", [b.tenant, brandB])))[0]!.id; await as(b.owner.id, (q) => q("select turn_on_automation($1,1)", [autoB])); await sql("insert into automation_runs (tenant_id,automation_id,version_id,event_key,status) select tenant_id,id,live_version_id,'iso','done' from automations where id=$1", [autoB]);
    await sql("select app.notify($1,$2,'task','task_due','iso','{}',null,null)", [b.tenant, b.owner.id]); await as(b.owner.id, (q) => q("select save_notification_settings($1,'[{\"kind\":\"task\",\"in_app\":true,\"email\":false}]')", [b.tenant]));
    const ticket = (await as(b.owner.id, (q) => q("select open_ticket($1,'Private question','question','normal','Private words') r", [b.tenant])))[0]!.r; ticketB = ticket.id; await as(b.owner.id, (q) => q("select add_support_file(gen_random_uuid(),$1,'a.pdf','application/pdf',10)", [ticket.message]));
    siteB = (await as(b.owner.id, (q) => q("select add_site($1,$2,'https://private.example',true) id", [b.tenant, brandB])))[0]!.id; checkB = (await as(b.owner.id, (q) => q("select request_site_check($1) id", [siteB])))[0]!.id;
    await sql("update ai_jobs set status='running', lock_token=$2 where entity_id=$1", [checkB, checkB]); await sql("select complete_site_check(id,lock_token,$2) from ai_jobs where entity_id=$1", [checkB, JSON.stringify({ pages: [{ url: "https://private.example/", status: 200, title: "Private", words: 1, ms: 1, problems: 1 }], issues: [{ code: "slow", severity: "low", count: 1, items: [] }], answers: [], known: 1, stopped: null })]);
    await as(b.owner.id, (q) => q("select hide_site_issue($1,'slow',true)", [siteB])); entryB = (await as(b.owner.id, (q) => q("select save_calendar_entry($1,null,$2,'campaign','Private launch','',current_date,current_date) id", [b.tenant, brandB])))[0]!.id;
    strategyB = (await as(b.owner.id, (q) => q("select save_strategy($1,null,null,$2,'Private strategy','leads',current_date,current_date,'','','',null,null,null,'[]') id", [b.tenant, brandB])))[0]!.id;
    folderB = (await as(b.owner.id, (q) => q("select save_media_folder($1,$2,null,'Private folder') id", [b.tenant, brandB])))[0]!.id; fileB = (await sql("select gen_random_uuid() id"))[0]!.id;
    await as(b.owner.id, (q) => q("insert into brand_assets (id, tenant_id, brand_id, kind, name, mime, bytes, folder_id) values ($1,$2,$3,'video','Private film','video/mp4',1000,$4)", [fileB, b.tenant, brandB, folderB]));
    factB = (await as(b.owner.id, (q) => q("select save_fact($1,null,$2,'price','Private price','₹1','') id", [b.tenant, brandB])))[0]!.id; await sql("update ai_jobs set status='succeeded' where tenant_id=$1 and status in ('queued','running')", [b.tenant]);
    commandB = (await as(b.owner.id, (q) => q("select request_command($1,$2,'Private request','iso-command-1') id", [b.tenant, brandB])))[0]!.id;
    await sql("update ai_jobs set status='running', lock_token=$1 where entity_id=$1", [commandB]); await sql("select complete_command_job(id,lock_token,'','[{\"kind\":\"task\",\"title\":\"Private step\",\"details\":{}}]','{}','rules') from ai_jobs where entity_id=$1", [commandB]);
    stepB = await one("select id from command_steps where command_id=$1", [commandB]);
    waB = (await as(b.owner.id, (q) => q("select start_whatsapp_practice($1,$2) id", [b.tenant, brandB])))[0]!.id; chatB = (await as(b.owner.id, (q) => q("select write_as_customer($1,null,'Private customer','Private words') id", [waB])))[0]!.id;
    await as(b.owner.id, (q) => q("select save_quick_reply($1,null,'Private','Private')", [b.tenant]));
    adB = (await as(b.owner.id, (q) => q("select save_ad_plan($1,null,null,$2,'meta_ads','Private campaign','leads','',10000,null,current_date,current_date+5,'{}','{}',$3,null,false,'iso-ad-plan-1') id", [b.tenant, brandB, NO_WORDS])))[0]!.id;
    videoB = (await as(b.owner.id, (q) => q("select save_video($1,null,null,$2,'Private video','tall','{}',$3,false,'iso-video-1') id", [b.tenant, brandB, ONE_SCENE])))[0]!.id; renderB = (await as(b.owner.id, async (q) => q("select make_video($1,(select revision from videos where id=$1)) id", [videoB])))[0]!.id;
    if (!(await feature(b.tenant, "module.voice")).has_access) await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.voice',true,'test')", [b.tenant]);
    voiceB = (await as(b.owner.id, (q) => q("select save_voice_assistant($1,$2,true,'en','Private greeting','{}','Bye',5,'{1}',10,18) id", [b.tenant, brandB])))[0]!.id; callB = (await as(b.owner.id, (q) => q("select start_practice_call($1,'in',null) id", [voiceB])))[0]!.id;
    await as(b.owner.id, (q) => q("select stop_all_calls($1,true), block_number($1,'9840012345','Private')", [b.tenant])); blockB = await one("select id from voice_blocks where tenant_id=$1", [b.tenant]);
    planB = (await as(b.owner.id, (q) => q("select request_post_plan($1,$2,'Private plan',current_date+2,current_date+2,'{1,2,3,4,5,6,7}','10:00','{facebook}','en','{}','iso-post-plan-1') id", [b.tenant, brandB])))[0]!.id; planItemB = await one("select id from post_plan_items where plan_id=$1", [planB]);
    helpB = (await as(b.owner.id, (q) => q("select ask_help($1,'Private question',null) id", [b.tenant])))[0]!.id;
    const docB = await one("insert into brand_assets (tenant_id, brand_id, kind, name, mime, bytes) values ($1,$2,'document','Private.csv','text/csv',10) returning id", [b.tenant, brandB]); await sql("insert into knowledge_documents (asset_id, tenant_id, brand_id) values ($1,$2,$3)", [docB, b.tenant, brandB]); await sql("insert into document_parts (asset_id, n, tenant_id, kind, title, body) values ($1,1,$2,'other','Private','Private')", [docB, b.tenant]);
    if (!(await feature(b.tenant, "module.email")).has_access) await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, reason) values ($1,'module.email',true,'test')", [b.tenant]);
    await as(b.owner.id, (q) => q("select save_email_sender($1,$2,'Private sender','private@example.com','1 Private Street, Chennai')", [b.tenant, brandB])); await as(b.owner.id, (q) => q("select add_email_contacts($1,$2,'[{\"email\":\"private@person.example\"}]','','typed','Private note',true)", [b.tenant, brandB])); contactB = await one("select id from email_contacts where tenant_id=$1", [b.tenant]);
    emailB = (await as(b.owner.id, (q) => q("select save_email($1,null,null,$2,'Private email','Private subject','','{\"blocks\":[{\"type\":\"text\",\"text\":\"Private words\"}]}','','{}',false,'iso-email-1')->>'id' id", [b.tenant, brandB])))[0]!.id; await sql("insert into email_messages (tenant_id, email_id, recipient) values ($1,$2,'private@person.example')", [b.tenant, emailB]); hookB = (await as(b.owner.id, (q) => q("select save_webhook($1,null,'Private system','https://private.example/in') id", [b.tenant])))[0]!.id; await as(b.owner.id, (q) => q("select test_webhook($1)", [hookB])); await sql("insert into email_blocks (tenant_id, brand_id, email, reason) values ($1,$2,'gone@person.example','asked')", [b.tenant, brandB]);
    const paidB = (await sql("select p.id, p.provider_payment_id ref, p.amount_minor n from payments p join orders o on o.id=p.order_id where o.tenant_id=$1 or o.id in (select order_id from invoices where tenant_id=$1) limit 1", [b.tenant]))[0]!; await one("select record_refund('sandbox',$1,'rf_' || $1,null,$2,'INR','done')", [paidB.ref, paidB.n]);
    await as(b.owner.id, (q) => q("select add_task_steps($1,'{Private step}')", [taskB])); taskStepB = await one("select id from task_steps where task_id=$1", [taskB]);
    reportB = (await as(b.owner.id, (q) => q("select save_report_mail($1,null,$2,'week',1,9,$3) id", [b.tenant, brandB, [b.owner.id]])))[0]!.id;
    const source = (await as(b.owner.id, (q) => q("select save_lead_source($1,null,$2,'api','Private source',null,true) r", [b.tenant, brandB])))[0]!.r; sourceB = source.id; await sql("select receive_lead($1,'api',$2,'iso-1','{\"name\":\"Private visitor\",\"phone\":\"9840012377\"}','website','','',false)", [sourceB, source.key]);
    await as(b.owner.id, (q) => q("select save_landing_page(id,version,name,slug,'{\"sections\":[{\"type\":\"hero\",\"heading\":\"Private change\"}]}') from landing_pages where id=$1", [pageB])); pageTestB = (await as(b.owner.id, (q) => q("select start_page_test(id,version,false) id from landing_pages where id=$1", [pageB])))[0]!.id;
    await sql("insert into page_reports (tenant_id, page_id, reason, details) values ($1,$2,'scam','Private report')", [b.tenant, pageB]);
    await sql("insert into entitlement_overrides (tenant_id, feature_key, is_enabled, is_unlimited, reason) values ($1,'custom_domains',true,true,'Isolation test')", [b.tenant]); await as(b.owner.id, (q) => q("select add_page_domain($1,$2,$3,$4)", [b.tenant, brandB, `iso-${brandB.slice(0, 8)}.private.test`, pageB]));
    await sql("insert into whatsapp_templates (tenant_id, brand_id, number_id, title, name, category, language, body) select tenant_id, brand_id, id, 'Private', 'private_'||substr(md5(random()::text),1,10), 'utility', 'en', 'Private' from whatsapp_numbers where tenant_id=$1 limit 1", [b.tenant]);
    await sql("insert into social_accounts (tenant_id, brand_id, channel, kind, name) values ($1,$2,'facebook','practice','Private')", [b.tenant, brandB]);
    await sql("insert into lead_fetches (tenant_id, source_id, external_id) select tenant_id, id, '77' from lead_sources where tenant_id=$1 limit 1", [b.tenant]);
    await sql("insert into autopilots (tenant_id, brand_id, about, weekdays, at_time, channels, language) values ($1,$2,'Private plans','{1}','10:00','{facebook}','en')", [b.tenant, brandB]);
    await sql("insert into ad_looks (plan_id, tenant_id, day) select id, tenant_id, current_date from ad_plans where tenant_id=$1 limit 1", [b.tenant]); const phoneB = await one("insert into push_devices (user_id, address, platform, session_id) values ($1,'iso-'||gen_random_uuid(),'ios',gen_random_uuid()) returning id", [b.owner.id]); await sql("insert into push_messages (tenant_id, user_id, device_id, event, dedupe_key) values ($1,$2,$3,'task_due','iso')", [b.tenant, b.owner.id, phoneB]);
    await as(b.owner.id, (q) => q("select save_booking_page($1,null,$2,$3,$4)", [b.tenant, brandB, JSON.stringify({ title: "Private visit", minutes: 30, gap_minutes: 0, place_kind: "phone", hours: [{ day: 1, from: "10:00", to: "12:00" }], notice_hours: 0, days_ahead: 30 }), [b.owner.id]])); await as(b.owner.id, (q) => q("select add_days_off($1,null,current_date+1,current_date+2,'Private')", [b.tenant])); await as(b.owner.id, (q) => q("select create_appointment(id,'Private',now()+interval '3 days',30,$2,'phone','','',false) from leads where tenant_id=$1 limit 1", [b.tenant, b.owner.id]));
    ruleB = (await as(b.owner.id, (q) => q("select save_lead_rule($1,null,'{\"name\":\"Private rule\",\"cities\":[\"Salem\"]}',$2) id", [b.tenant, [b.owner.id]])))[0]!.id; taskFileB = await one("select gen_random_uuid()"); await as(b.owner.id, (q) => q("select add_task_file($1,$2,'Private.pdf','application/pdf',10)", [taskFileB, taskB]));
    await sql("insert into tenant_looks (tenant_id, name, colour) values ($1,'Private look','#112233')", [b.tenant]);
    const auto = await one("select id from begin_autopay($1,$2,'sandbox','9840012345')", [b.owner.id, b.tenant]); await sql("select attach_autopay_order($1,'c',$2)", [auto, `iso-${auto}`]); await sql("select record_autopay_approval('sandbox',$1,$2,100,$3,'Private card')", [`iso-${auto}`, `iso-pay-${auto}`, `iso-tok-${auto}`]); await sql("insert into autopay_charges (tenant_id, mandate_id, period_end, amount_minor, currency, charge_after, status) values ($1,$2,now(),1,'INR',now(),'skipped')", [b.tenant, auto]);
    // The sweep proves nothing about a table with no rows in it.
    for (const t of ["lead_rules", "lead_rule_people", "task_files", "booking_pages", "booking_hosts", "booking_days_off", "appointments", "ad_looks", "push_messages", "page_domains", "page_reports", "tenant_looks", "autopilots", "social_accounts", "lead_fetches", "whatsapp_templates", "autopay_mandates", "autopay_charges", "task_steps", "report_mails", "lead_sources", "lead_receipts", "landing_page_tests", "refunds", "credit_notes", "lead_stages", "lead_forms", "leads", "lead_activities", "lead_rotation", "landing_pages", "landing_page_versions", "landing_page_days", "tasks", "task_activities", "notifications", "notification_settings", "automations", "automation_versions", "automation_runs", "webhooks", "webhook_deliveries", "support_tickets", "support_messages", "support_files", "sites", "site_checks", "site_pages", "site_issues", "site_issue_marks", "calendar_entries", "strategies", "media_folders", "knowledge_facts", "commands", "command_steps", "whatsapp_numbers", "whatsapp_chats", "whatsapp_messages", "whatsapp_quick_replies", "ad_plans", "videos", "video_renders", "voice_assistants", "voice_stops", "voice_blocks", "voice_calls", "voice_lines", "help_questions", "knowledge_documents", "document_parts", "lead_scores", "post_plans", "post_plan_items", "email_senders", "email_contacts", "email_blocks", "emails", "email_messages"]) expect(await one(`select count(*) from ${t} where tenant_id=$1`, [b.tenant]), t).toBeGreaterThan(0);
  });

  it("every public table has RLS enabled", async () => {
    expect(await sql("select relname from pg_class c join pg_namespace n on n.oid = relnamespace where nspname='public' and relkind='r' and not relrowsecurity")).toEqual([]);
  });

  it("company A cannot read any row belonging to company B, in any tenant-owned table", async () => {
    const tables = (await sql("select table_name from information_schema.columns where table_schema='public' and column_name='tenant_id' and table_name in (select tablename from pg_tables where schemaname='public')")).map((r) => r.table_name);
    expect(tables.length).toBeGreaterThan(15);
    for (const t of tables) {
      const rows = await as(a.owner.id, (q) => q(`select count(*)::int n from ${t === "invitations" ? "(select tenant_id from invitations) x" : `public.${t}`} where tenant_id = $1`, [b.tenant]))
        .catch((e) => { expect(e.message).toMatch(/permission denied/); return [{ n: 0 }]; });
      expect(rows[0]!.n, t).toBe(0);
    }
    expect(await as(a.owner.id, (q) => q("select id from tenants where id = $1", [b.tenant]))).toEqual([]);
  });

  it("company A cannot write into company B", async () => {
    await expect(as(a.owner.id, (q) => q("insert into brands (tenant_id, name) values ($1,'x')", [b.tenant]))).rejects.toThrow(/row-level security/);
    await as(a.owner.id, (q) => q("update brands set name = 'hacked' where id = $1", [brandB]));
    expect(await one("select name from brands where id = $1", [brandB])).not.toBe("hacked");
    // A project in tenant A cannot point at tenant B's brand.
    await expect(as(a.owner.id, (q) => q("insert into projects (tenant_id, brand_id, name) values ($1,$2,'x')", [a.tenant, brandB]))).rejects.toThrow();
    for (const call of ["update_company($1,'{\"name\":\"hacked\"}')", "set_cancel_at_period_end($1,true)", "get_entitlements($1)"])
      await expect(as(a.owner.id, (q) => q(`select * from ${call}`, [b.tenant])), call).rejects.toThrow(/FORBIDDEN/);
    for (const call of ["archive_design($1)", "export_design($1,'png')", "cancel_poster($1)", "submit_design($1,null,'')", "save_design_version($1,null,'{}')", "choose_design_version($1,null)", "make_poster_size($1,null,'a4','x','{}')"])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [designB])), call).rejects.toThrow(/NOT_FOUND/);
    for (const call of ["archive_post($1)", "cancel_post($1)", "export_post_picture($1)", "schedule_post($1,null)", "submit_post($1,null,'')", "save_post($1,null,'x','{}',null,null)", "record_delivery($1,'facebook','posted',null)"])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [postB])), call).rejects.toThrow(/NOT_FOUND/);
    for (const call of ["update_lead($1,1,'{}','phone','unknown')", "move_lead($1,null,'')", "assign_lead($1,null)", "log_lead_activity($1,'note','x',false)", "set_lead_follow_up($1,null,'')", "delete_lead($1)"])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [leadB])), call).rejects.toThrow(/NOT_FOUND/);
    for (const call of ["save_landing_page($1,1,'x','x-y-z','{}')", "publish_landing_page($1,1,false)", "unpublish_landing_page($1)", "delete_landing_page($1)", `restore_landing_page($1,'${pageVersionB}')`])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [pageB])), call).rejects.toThrow(/NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select create_landing_page($1,$2,'x','iso-x-y','{}')", [b.tenant, brandB]))).rejects.toThrow(/FORBIDDEN/);
    for (const call of ["import_leads($1,null,'[{}]','other','unknown',false)", "export_leads($1,null)", "save_lead_stages($1,'[]')", "set_lead_rotation($1,'{}')", "save_lead_form($1,null,null,'x','','{}','',null,true)", "marketing_report($1,'2026-01-01','2026-01-31',null)", "export_marketing_report($1,'2026-01-01','2026-01-31',null)", `save_ad_spend($1,null,'${brandB}','other','','2026-01-01','2026-01-02',100)`])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [b.tenant])), call).rejects.toThrow(/FORBIDDEN/);
    for (const call of ["set_task_status($1,'done')", "comment_on_task($1,'x')", "delete_task($1)"]) await expect(as(a.owner.id, (q) => q(`select ${call}`, [taskB])), call).rejects.toThrow(/NOT_FOUND/);
    for (const [call, id] of [["add_task_steps($1,'{x}')", taskB], ["move_lead_rule($1,true)", ruleB], ["delete_lead_rule($1)", ruleB], ["delete_task_file($1)", taskFileB], ["add_task_file(gen_random_uuid(),$1,'x','application/pdf',1)", taskB], ["set_task_step($1,true)", taskStepB], ["delete_task_step($1)", taskStepB], ["delete_report_mail($1)", reportB], ["new_lead_source_key($1)", sourceB], ["delete_lead_source($1)", sourceB], ["start_page_test($1,2,false)", pageB], ["end_page_test($1,'b')", pageTestB]])
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [id])), call).rejects.toThrow(/NOT_FOUND/);
    const ownBrand = await addBrand(a.owner.id, a.tenant), task = (tenant: string, id: string | null, brand: string | null, to: string | null, lead: string | null) => as(a.owner.id, (q) => q("select save_task($1,$2,1,$3,'x','','normal',null,'none',$4,$5)", [tenant, id, brand, to, lead]));
    for (const [tenant, mail, brand] of [[b.tenant, null, null], [a.tenant, reportB, null], [a.tenant, null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_report_mail($1,$2,$3,'week',1,9,$4)", [tenant, mail, brand, [a.owner.id]]))).rejects.toThrow(/FORBIDDEN|NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select save_report_mail($1,null,null,'week',1,9,$2)", [a.tenant, [b.owner.id]]))).rejects.toThrow(/REPORT_READER_CANNOT_SEE/);
    for (const [tenant, source, brand] of [[b.tenant, null, brandB], [a.tenant, sourceB, ownBrand], [a.tenant, null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_lead_source($1,$2,$3,'api','x',null,true)", [tenant, source, brand]))).rejects.toThrow(/FORBIDDEN|NOT_FOUND|BRAND_NOT_ACTIVE/);
    const ruleOf = (tenant: string, id: string | null, brand: string | null, who: string) => as(a.owner.id, (q) => q("select save_lead_rule($1,$2,$3,$4)", [tenant, id, JSON.stringify({ name: "x", cities: ["x"], brand }), [who]]));
    for (const [tenant, id, brand, who] of [[b.tenant, null, null, b.owner.id], [a.tenant, ruleB, null, a.owner.id], [a.tenant, null, brandB, a.owner.id], [a.tenant, null, null, b.owner.id]] as const) await expect(ruleOf(tenant, id, brand, who)).rejects.toThrow(/FORBIDDEN|NOT_FOUND|INVALID_ASSIGNEE/);
    await expect(as(a.owner.id, (q) => q("select test_lead_rules($1,$2,'form','{}')", [b.tenant, brandB]))).rejects.toThrow(/FORBIDDEN/); expect(await as(a.owner.id, (q) => q("select * from task_people($1)", [taskB]))).toEqual([]);
    await expect(task(b.tenant, null, null, null, null)).rejects.toThrow(/FORBIDDEN/); await expect(task(a.tenant, taskB, null, null, null)).rejects.toThrow(/NOT_FOUND/); await expect(task(a.tenant, null, brandB, null, null)).rejects.toThrow(/NOT_FOUND/); await expect(task(a.tenant, null, ownBrand, b.owner.id, null)).rejects.toThrow(/INVALID_TASK_ASSIGNEE/); await expect(task(a.tenant, null, null, null, leadB)).rejects.toThrow(/NOT_FOUND/);
    await as(a.owner.id, (q) => q("select mark_notifications_read($1,null)", [b.tenant])); expect(await one("select count(*) from notifications where tenant_id=$1 and read_at is not null", [b.tenant])).toBe(0); await expect(as(a.owner.id, (q) => q("select save_notification_settings($1,'[]')", [b.tenant]))).rejects.toThrow(/FORBIDDEN/);
    for (const c of ["turn_on_automation($1,1)", "turn_off_automation($1)", "delete_automation($1)", "test_automation($1,null)", "restore_automation($1,$1)"]) await expect(as(a.owner.id, (q) => q(`select ${c}`, [autoB])), c).rejects.toThrow(/NOT_FOUND/);
    for (const [call, id] of [["change_email_contact($1,'delete',null)", contactB], ["set_email_use($1,null,true)", emailB], ["delete_webhook($1)", hookB], ["webhook_secret($1)", hookB], ["test_webhook($1)", hookB], ["request_email_approval($1,null,'')", emailB], ["send_test_email($1,null)", emailB], ["schedule_email($1,null,null)", emailB], ["control_email($1,'delete')", emailB], ["confirm_fact($1)", factB], ["delete_fact($1)", factB], ["run_command($1,1)", commandB], ["cancel_command($1)", commandB], ["save_command_step($1,1,'x','{}')", stepB], ["skip_command_step($1,1,true)", stepB], ["send_chat_reply($1,'x',1,false,'k')", chatB], ["add_chat_note($1,'x')", chatB], ["set_chat_mode($1,'ai')", chatB], ["assign_chat($1,null)", chatB], ["close_chat($1,true)", chatB], ["save_chat_tags($1,'{}')", chatB], ["make_chat_lead($1)", chatB], ["delete_chat($1)", chatB], ["save_whatsapp_number($1,'x',true,'ai','i','h',true)", waB], ["write_as_customer($1,null,'x','x')", waB], ["submit_ad_plan($1,$1,'')", adB], ["record_ad_running($1,true)", adB], ["archive_ad_plan($1)", adB], ["cancel_ad_writing($1)", adB], ["save_ad_results($1,null,current_date,current_date,1,1,1,1)", adB], ["delete_ad_results($1,$1)", adB], ["ad_advice($1)", adB], ["make_video($1,$1)", videoB], ["cancel_video_work($1)", videoB], [`submit_video($1,'${renderB}','')`, videoB], ["export_video($1,'video')", videoB], ["archive_video($1)", videoB], ["start_practice_call($1,'in',null)", voiceB], ["speak_as_caller($1,'x',1)", callB], ["hang_up($1)", callB], ["delete_practice_call($1)", callB], ["rate_help($1,true)", helpB], ["link_help_ticket($1,$1)", helpB], ["approve_post_plan($1,1)", planB], ["cancel_post_plan($1)", planB], [`save_plan_post($1,1,'x','xxxxx','offer','',now()+interval '1 day')`, planItemB], ["skip_plan_post($1,1,true)", planItemB]] as const)
      await expect(as(a.owner.id, (q) => q(`select ${call}`, [id])), call).rejects.toThrow(/NOT_FOUND/);
    for (const [tenant, fact, brand] of [[b.tenant, null, null], [b.tenant, factB, brandB], [a.tenant, factB, null], [a.tenant, null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_fact($1,$2,$3,'other','x','y','')", [tenant, fact, brand]))).rejects.toThrow(/FORBIDDEN|NOT_FOUND/);
    for (const tenant of [a.tenant, b.tenant]) await expect(as(a.owner.id, (q) => q("select request_post_plan($1,$2,'Take it over',current_date+2,current_date+2,'{1,2,3,4,5,6,7}','10:00','{facebook}','en','{}','iso-post-plan-2')", [tenant, brandB]))).rejects.toThrow(/FORBIDDEN|BRAND_NOT_ACTIVE/);
    for (const c of ["stop_all_calls($1,false)", "block_number($1,'9840012399','')", `unblock_number($1,'${blockB}')`, `save_voice_assistant($1,'${brandB}',true,'en','x','{}','x',5,'{1}',10,18)`]) await expect(as(a.owner.id, (q) => q(`select ${c}`, [b.tenant])), c).rejects.toThrow(/FORBIDDEN/);
    for (const [tenant, follows, why] of [[b.tenant, null, /FORBIDDEN/], [b.tenant, helpB, /FORBIDDEN/], [a.tenant, helpB, /NOT_FOUND/]] as const) await expect(as(a.owner.id, (q) => q("select ask_help($1,'Hello there',$2)", [tenant, follows]))).rejects.toThrow(why);
    const ad = (tenant: string, plan: string | null, brand: string, design: string | null = null) => as(a.owner.id, (q) => q("select save_ad_plan($1,$2,null,$3,'meta_ads','x','leads','',10000,null,current_date,current_date+5,'{}','{}',$4,$5,false,gen_random_uuid()::text)", [tenant, plan, brand, NO_WORDS, design]));
    await expect(ad(b.tenant, null, brandB)).rejects.toThrow(/FORBIDDEN/); await expect(ad(a.tenant, null, brandB)).rejects.toThrow(/FORBIDDEN|BRAND_NOT_ACTIVE/); await expect(ad(a.tenant, adB, ownBrand)).rejects.toThrow(/NOT_FOUND/); await expect(ad(a.tenant, null, ownBrand, designB)).rejects.toThrow(/POSTER_NOT_APPROVED/);
    const video = (tenant: string, id: string | null, brand: string, document = ONE_SCENE) => as(a.owner.id, (q) => q("select save_video($1,$2,null,$3,'x','tall','{}',$4,false,gen_random_uuid()::text)", [tenant, id, brand, document]));
    await expect(video(b.tenant, null, brandB)).rejects.toThrow(/FORBIDDEN/); await expect(video(a.tenant, null, brandB)).rejects.toThrow(/FORBIDDEN|BRAND_NOT_ACTIVE/); await expect(video(a.tenant, videoB, ownBrand)).rejects.toThrow(/NOT_FOUND/); await expect(video(a.tenant, null, ownBrand, ONE_SCENE.replace('"media":null', `"media":"${fileB}"`))).rejects.toThrow(/INVALID_VIDEO_FILE/);
    for (const tenant of [a.tenant, b.tenant]) await expect(as(a.owner.id, (q) => q("select request_command($1,$2,'Take it over','iso-command-2')", [tenant, brandB]))).rejects.toThrow(/FORBIDDEN|BRAND_NOT_ACTIVE/);
    for (const tenant of [a.tenant, b.tenant]) for (const c of ["save_email_sender($1,$2,'x','x@example.com','Somewhere 12345')", "add_email_contacts($1,$2,'[{\"email\":\"x@example.com\"}]','','typed','note',true)", "add_leads_to_emails($1,$2,'')", "save_webhook($1,$2,'x','https://x.example')", "save_email($1,null,null,$2,'x','x','','{\"blocks\":[{\"type\":\"divider\"}]}','','{}',false,'k')"]) await expect(as(a.owner.id, (q) => q(`select ${c}`, [tenant, brandB])), c).rejects.toThrow(/FORBIDDEN|NOT_FOUND|BRAND_NOT_ACTIVE/);
    expect(await as(a.owner.id, (q) => q("select * from email_totals($1,$2)", [b.tenant, [emailB]]))).toEqual([]); expect((await as(a.owner.id, (q) => q("select people from email_groups($1,$2)", [b.tenant, brandB])))[0]!.people).toBe(0);
    await expect(as(a.owner.id, (q) => q("select delete_media_folder($1)", [folderB]))).rejects.toThrow(/NOT_FOUND/); await expect(as(a.owner.id, (q) => q("select save_asset($1,'Mine','','{}',null,'own','',null)", [fileB]))).rejects.toThrow(/NOT_FOUND/);
    for (const [tenant, brand, folder] of [[b.tenant, brandB, null], [a.tenant, brandB, null], [b.tenant, brandB, folderB]]) await expect(as(a.owner.id, (q) => q("select save_media_folder($1,$2,$3,'x')", [tenant, brand, folder]))).rejects.toThrow(/NOT_FOUND/);
    expect(await as(a.owner.id, (q) => q("select * from search_workspace($1,'private')", [b.tenant]))).toEqual([]); expect(await as(b.owner.id, (q) => q("select distinct kind from search_workspace($1,'private') order by 1", [b.tenant]))).not.toEqual([]);
    for (const c of ["request_site_check($1)", "repeat_site_check($1,null)", "save_site_topics($1,'{x}')", "delete_site($1)", "hide_site_issue($1,'slow',false)", "make_site_task($1,'slow','x','')"]) await expect(as(a.owner.id, (q) => q(`select ${c}`, [siteB])), c).rejects.toThrow(/NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select cancel_site_check($1)", [checkB]))).rejects.toThrow(/NOT_FOUND/); await expect(as(a.owner.id, (q) => q("select delete_calendar_entry($1)", [entryB]))).rejects.toThrow(/NOT_FOUND/);
    for (const [tenant, brand] of [[b.tenant, brandB], [a.tenant, brandB]]) await expect(as(a.owner.id, (q) => q("select add_site($1,$2,'https://x.example',true)", [tenant, brand]))).rejects.toThrow(/FORBIDDEN|BRAND_NOT_ACTIVE/);
    for (const f of ["delete_strategy($1)", "set_strategy_status($1,'active')"]) await expect(as(a.owner.id, (q) => q(`select ${f}`, [strategyB]))).rejects.toThrow(/NOT_FOUND/);
    for (const [tenant, strategy, brand] of [[b.tenant, null, brandB], [a.tenant, strategyB, brandB], [b.tenant, strategyB, brandB], [a.tenant, null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_strategy($1,$2,1,$3,'x','leads',current_date,current_date,'','','',null,null,null,'[]')", [tenant, strategy, brand]))).rejects.toThrow(/FORBIDDEN|NOT_FOUND/);
    for (const [tenant, entry, brand] of [[b.tenant, null, null], [a.tenant, entryB, null], [b.tenant, entryB, brandB], [a.tenant, null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_calendar_entry($1,$2,$3,'event','x','',current_date,null)", [tenant, entry, brand]))).rejects.toThrow(/FORBIDDEN|NOT_FOUND/);
    for (const c of ["reply_to_ticket($1,'x')", "solve_ticket($1)", "rate_ticket($1,'good','')"]) await expect(as(a.owner.id, (q) => q(`select ${c}`, [ticketB])), c).rejects.toThrow(/NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select open_ticket($1,'x','question','normal','x')", [b.tenant]))).rejects.toThrow(/FORBIDDEN/); await expect(as(a.owner.id, (q) => q("select admin_reply_ticket($1,'x','waiting')", [ticketB]))).rejects.toThrow(/FORBIDDEN/);
    const rule = (tenant: string, id: string | null, brand: string | null, steps: object[]) => as(a.owner.id, (q) => q("select save_automation($1,$2,1,'x',$3,'lead_created','{}',$4)", [tenant, id, brand, JSON.stringify(steps)])); const note = [{ type: "note", text: "x" }];
    await expect(rule(b.tenant, null, null, note)).rejects.toThrow(/FORBIDDEN/); await expect(rule(a.tenant, autoB, null, note)).rejects.toThrow(/NOT_FOUND/); await expect(rule(a.tenant, null, brandB, note)).rejects.toThrow(/NOT_FOUND/); await expect(rule(a.tenant, null, null, [{ type: "assign", to: b.owner.id }])).rejects.toThrow(/person/); await expect(rule(a.tenant, null, null, [{ type: "stage", stage: await one("select id from lead_stages where tenant_id=$1 limit 1", [b.tenant]) }])).rejects.toThrow(/STEP:1:stage/);
    const spendB = await one("insert into ad_spend (tenant_id, brand_id, source, from_day, to_day, amount_minor) values ($1,$2,'other','2026-01-01','2026-01-02',100) returning id", [b.tenant, brandB]);
    await expect(as(a.owner.id, (q) => q("select delete_ad_spend($1)", [spendB]))).rejects.toThrow(/NOT_FOUND/); expect(await as(a.owner.id, (q) => q("select id from ad_spend where id=$1", [spendB]))).toEqual([]);
    for (const [entry, brand] of [[spendB, await addBrand(a.owner.id, a.tenant)], [null, brandB]]) await expect(as(a.owner.id, (q) => q("select save_ad_spend($1,$2,$3,'other','','2026-01-01','2026-01-02',5)", [a.tenant, entry, brand]))).rejects.toThrow(/NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select marketing_report($1,'2026-01-01','2026-01-31',$2)", [a.tenant, brandB]))).resolves.toMatchObject([{ marketing_report: { now: { spend: 0 } } }]);
    expect((await as(a.owner.id, (q) => q("select lead_report($1,'2020-01-01',null) r", [b.tenant])))[0]!.r.total).toBe(0);
    await expect(as(a.owner.id, (q) => q("select save_lead_form($1,$2,null,'x','','{}','',null,true)", [a.tenant, formB]))).rejects.toThrow(/NOT_FOUND/);
    await expect(as(a.owner.id, (q) => q("select create_lead($1,$2,'{\"name\":\"x\",\"phone\":\"9840012346\"}','phone','unknown','',null)", [a.tenant, brandB]))).rejects.toThrow();
    // Nor can A start a post in B, or attach B's poster or post to its own work.
    const brandA = await addBrand(a.owner.id, a.tenant);
    const make = (tenant: string, brand: string, post: string | null, design: string | null) => as(a.owner.id, (q) => q("select request_post($1,$2,$3,'x','{}','{facebook}','{\"facebook\":\"x\"}',$4,null,null,gen_random_uuid()::text)", [tenant, brand, post, design]));
    await expect(make(b.tenant, brandB, null, null)).rejects.toThrow(/FORBIDDEN/); await expect(make(a.tenant, brandA, postB, null)).rejects.toThrow(/NOT_FOUND/); await expect(make(a.tenant, brandA, null, designB)).rejects.toThrow(/ASSET_NOT_FOUND/);
  });

  it("anonymous visitors see no tables", async () => {
    for (const t of ["lead_rules", "lead_rule_people", "task_files", "booking_pages", "booking_hosts", "booking_days_off", "appointments", "push_devices", "push_messages", "ad_looks", "page_domains", "page_reports", "tenant_looks", "autopilots", "social_accounts", "lead_fetches", "whatsapp_templates", "autopay_mandates", "autopay_charges", "task_steps", "report_mails", "lead_sources", "lead_receipts", "landing_page_tests", "tenants", "brands", "plans", "orders", "website_leads", "leads", "lead_forms", "landing_pages", "landing_page_versions", "landing_page_days", "ad_spend", "tasks", "task_activities", "notifications", "notification_settings", "automations", "automation_versions", "automation_runs", "webhooks", "webhook_deliveries", "support_tickets", "support_messages", "support_files", "help_articles", "sites", "site_checks", "site_pages", "site_issues", "site_issue_marks", "calendar_entries", "strategies", "media_folders", "knowledge_facts", "commands", "command_steps", "whatsapp_numbers", "whatsapp_chats", "whatsapp_messages", "whatsapp_quick_replies", "ad_plans", "videos", "video_renders", "voice_assistants", "voice_stops", "voice_blocks", "voice_calls", "voice_lines", "help_questions", "knowledge_documents", "document_parts", "lead_scores", "post_plans", "post_plan_items", "email_senders", "email_contacts", "email_blocks", "emails", "email_messages"])
      await expect(as(null, (q) => q(`select * from ${t}`)), t).rejects.toThrow(/permission denied/);
  });

  it("clients cannot call server-only functions or write billing tables", async () => {
    const calls = ["record_payment('sandbox','x','y',1,'INR')", `reserve_usage('${a.tenant}','poster_generations',1,'k')`, `run_provisioning('${a.order.id}')`,
      `complete_free_order('${a.order.id}')`, "run_subscription_lifecycle()", `start_trial('${a.owner.id}','${a.order.plan_version_id}','monthly','{}')`,
      `create_order('${a.owner.id}',null,'new','sandbox')`,
      "run_report_mails()", `receive_lead('${a.order.id}','api','x','','{}','','','',false)`, "count_landing_event('x','view','a')",
      "claim_ai_job('x',60)", `complete_poster_job('${a.order.id}','${a.order.id}','[]')`, `fail_ai_job('${a.order.id}','${a.order.id}','x',false)`, "ai_worker_heartbeat('x','{}')",
      `record_ai_run('${a.tenant}',null,'a','t','local','m','succeeded',null,1,1,1)`,
      `finish_asset('${a.order.id}','x')`, `email_feedback('${a.order.id}','bounced')`, "run_site_checks()", "claim_webhook()", `finish_webhook('${a.order.id}',200,null,false)`, `complete_site_check('${a.order.id}','${a.order.id}','{}')`, `complete_post_job('${a.order.id}','${a.order.id}','{}','rules')`, `complete_ads_job('${a.order.id}','${a.order.id}','{}','rules')`, `complete_video_script('${a.order.id}','${a.order.id}','{}','rules')`, `complete_video_render('${a.order.id}','${a.order.id}',1,'x',1,'{}')`, `complete_call_turn('${a.order.id}','${a.order.id}','stop',false,false,'','{}','x')`, `complete_help_answer('${a.order.id}','${a.order.id}','x','{}','x')`, "run_post_reminders()", "run_lead_reminders()", "run_task_reminders()", "run_automations()", "run_support()", "run_lead_scores()", "run_ad_alerts()", "run_appointment_reminders()", "get_booking_page('x',null,null)", "book_appointment('x',now(),'{}','','','{}')", "get_visit('x')", "change_visit('x',now(),'')", "claim_pushes(1)", "finish_push(1,'sent',null)", `complete_document('${a.order.id}','${a.order.id}','[]','{}')`, "get_lead_form('x')", "submit_lead_form('x','{}','','','{}')",
      "get_landing_page('x')", "landing_page_asset('x',null)", "count_landing_event('x','view')", "submit_landing_page('x','x','{}','','','{}')"];
    for (const c of calls) await expect(as(a.owner.id, (q) => q(`select ${c}`)), c).rejects.toThrow(/permission denied/);
    for (const s of ["update subscriptions set amount_minor = 0", "update usage_counters set consumed = 0", "insert into platform_staff values (auth.uid(),'super_admin')",
      "update tenant_memberships set is_owner = true", "delete from audit_logs", "update tenants set status='active'", "select token_hash from invitations", "select * from email_outbox", "select * from ai_jobs", "select * from ai_runs", "update designs set status = 'approved'", "insert into approvals (tenant_id) values (null)", "update social_posts set status = 'approved'", "update social_deliveries set status = 'posted'", "insert into social_post_versions (tenant_id) values (null)", "update ai_providers set is_enabled = true", "update leads set assigned_to = auth.uid()", "delete from leads", "insert into ad_spend (tenant_id) values (null)", "delete from ad_spend", "update ad_plans set status = 'approved'", "update videos set status = 'approved'", "update video_renders set status = 'ready'", "delete from voice_blocks", "delete from voice_stops", "insert into voice_calls (tenant_id) values (null)", "delete from help_questions", "update knowledge_documents set status = 'ready'", "update document_parts set kept = true", "update lead_scores set score = 100", "update help_questions set status = 'none'", "update automations set is_on = true", "delete from automation_runs", "update tasks set status = 'done'", "insert into notifications (tenant_id) values (null)", "update notifications set read_at = now()", "delete from lead_activities", "update appointments set status = 'came'", "delete from booking_pages", "insert into lead_rotation values (null,null)", "update lead_stages set name = 'x'"])
      await expect(as(a.owner.id, (q) => q(s)), s).rejects.toThrow(/permission denied/);
  });

  it("only functions on the reviewed list are callable by signed-in users", async () => {
    const callable = (await sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = pronamespace where nspname='public' and has_function_privilege('authenticated', p.oid, 'execute')`)).map((r) => r.proname).sort();
    expect(callable).toMatchSnapshot();
  });
});

describe("roles and brands", () => {
  it("staff restricted to one brand cannot see or touch another", async () => {
    const { owner, tenant } = await company("growth");
    const [b1, b2] = [await addBrand(owner.id, tenant), await addBrand(owner.id, tenant)];
    const u = await addMember(tenant, owner.id, "team_leader", [b1]);
    expect((await as(u.id, (q) => q("select id from brands where tenant_id = $1", [tenant]))).map((r) => r.id)).toEqual([b1]);
    await as(u.id, (q) => q("insert into projects (tenant_id, brand_id, name) values ($1,$2,'ok')", [tenant, b1]));
    await expect(as(u.id, (q) => q("insert into projects (tenant_id, brand_id, name) values ($1,$2,'no')", [tenant, b2]))).rejects.toThrow(/row-level security/);
  });

  it("a member cannot grant permissions they do not hold, or promote themselves", async () => {
    const { owner, tenant } = await company("growth");
    const hr = await as(owner.id, (q) => q("select save_role($1,null,'HR',$2) id", [tenant, ["team.view", "team.invite", "team.manage", "roles.manage"]]));
    const admin = await one("select id from roles where tenant_id=$1 and key='company_admin'", [tenant]);
    const u = await newUser();
    const [inv] = await as(owner.id, (q) => q("select invite_member($1,$2,$3) id", [tenant, u.email, hr[0]!.id]));
    await as(u.id, async (q) => q("select accept_invitation($1)", [await one("select payload->>'token' from email_outbox where dedupe_key=$1", [`invite:${inv!.id}`])]));
    await expect(as(u.id, (q) => q("select save_role($1,null,'Super',$2)", [tenant, ["billing.manage"]]))).rejects.toThrow(/cannot_grant/);
    await expect(as(u.id, (q) => q("select invite_member($1,'x@test.local',$2)", [tenant, admin]))).rejects.toThrow(/cannot_grant/);
    const me = await one("select id from tenant_memberships where tenant_id=$1 and user_id=$2", [tenant, u.id]);
    await expect(as(u.id, (q) => q("select update_member($1,$2,$3,'active')", [tenant, me, hr[0]!.id]))).rejects.toThrow(/CANNOT_EDIT_SELF/);
    const ownerM = await one("select id from tenant_memberships where tenant_id=$1 and is_owner", [tenant]);
    await expect(as(u.id, (q) => q("select update_member($1,$2,$3,'disabled')", [tenant, ownerM, hr[0]!.id]))).rejects.toThrow(/OWNER_PROTECTED/);
  });

  it("role permission does not unlock a feature the plan lacks", async () => {
    const { owner, tenant } = await company("starter");
    const d = await as(owner.id, (q) => q("select authorize_action($1,'google_ads.manage') d", [tenant]));
    expect(d[0]!.d).toMatchObject({ allowed: false, reason: "upgrade_required" });
    const viewer = await addMember(tenant, owner.id, "viewer");
    const v = await as(viewer.id, (q) => q("select authorize_action($1,'meta_ads.manage') d", [tenant]));
    expect(v[0]!.d).toMatchObject({ allowed: false, reason: "no_permission" });
  });

  it("an invitation only works for the invited, verified email, and only once", async () => {
    const { owner, tenant } = await company();
    const [invited, thief] = [await newUser(), await newUser()];
    const role = await one("select id from roles where tenant_id=$1 and key='viewer'", [tenant]);
    const [inv] = await as(owner.id, (q) => q("select invite_member($1,$2,$3) id", [tenant, invited.email, role]));
    const token = await one("select payload->>'token' from email_outbox where dedupe_key=$1", [`invite:${inv!.id}`]);
    await expect(as(thief.id, (q) => q("select accept_invitation($1)", [token]))).rejects.toThrow(/EMAIL_MISMATCH/);
    await as(invited.id, (q) => q("select accept_invitation($1)", [token]));
    await as(invited.id, (q) => q("select accept_invitation($1)", [token]));
    expect(await one("select count(*) from tenant_memberships where tenant_id=$1 and user_id=$2", [tenant, invited.id])).toBe(1);
  });
});

describe("platform staff", () => {
  it("sees companies but not private content until a time-limited, audited grant", async () => {
    const { owner, tenant } = await company();
    const brand = await addBrand(owner.id, tenant);
    const s = await staff("support_executive");
    const see = () => as(s.id, (q) => q("select id from brands where id=$1", [brand]));
    expect(await as(s.id, (q) => q("select id from tenants where id=$1", [tenant]))).toHaveLength(1);
    expect(await see()).toEqual([]);
    await as(s.id, (q) => q("select admin_grant_support_access($1,'Customer ticket 1234')", [tenant]));
    expect(await see()).toHaveLength(1);
    await as(s.id, (q) => q("update brands set name='x' where id=$1", [brand]));
    expect(await one("select name from brands where id=$1", [brand])).not.toBe("x");
    await sql("update support_access_grants set expires_at = now() - interval '1 second' where tenant_id=$1", [tenant]);
    expect(await see()).toEqual([]);
    expect(await as(owner.id, (q) => q("select 1 from audit_logs where tenant_id=$1 and action='support_access.started'", [tenant]))).toHaveLength(1);
    // Ending access that is not open writes nothing, whoever calls it.
    const stranger = await newUser();
    for (const id of [stranger.id, s.id]) await as(id, (q) => q("select admin_end_support_access($1)", [tenant]));
    expect(await sql("select 1 from audit_logs where tenant_id=$1 and action='support_access.ended'", [tenant])).toHaveLength(0);
    await as(s.id, (q) => q("select admin_grant_support_access($1,'Customer ticket 1235')", [tenant]));
    await as(s.id, (q) => q("select admin_end_support_access($1)", [tenant]));
    expect(await see()).toEqual([]);
    expect(await sql("select 1 from audit_logs where tenant_id=$1 and action='support_access.ended'", [tenant])).toHaveLength(1);
  });

  it("admin functions reject customers and under-privileged staff", async () => {
    const { owner, tenant } = await company();
    const s = await staff("support_executive");
    for (const u of [owner, s]) {
      await expect(as(u.id, (q) => q("select admin_set_company_status($1,'suspended','because')", [tenant]))).rejects.toThrow(/FORBIDDEN/);
      await expect(as(u.id, (q) => q("select admin_save_plan(null,'{}','[]','[]')"))).rejects.toThrow(/FORBIDDEN/);
    }
    await expect(as(owner.id, (q) => q("select admin_dashboard()"))).rejects.toThrow(/FORBIDDEN/);
  });

  it("a suspended company can read and pay but not operate", async () => {
    const { owner, tenant } = await company();
    const admin = await staff();
    await as(admin.id, (q) => q("select admin_set_company_status($1,'suspended','Chargeback review')", [tenant]));
    await expect(addBrand(owner.id, tenant)).rejects.toThrow();
    const d = await as(owner.id, (q) => q("select authorize_action($1,'settings.manage') a, authorize_action($1,'billing.view') b", [tenant]));
    expect([d[0]!.a.allowed, d[0]!.b.allowed]).toEqual([false, true]);
    expect(await sql("select reserve_usage($1,'poster_generations',1,'s') r", [tenant])).toMatchObject([{ r: { ok: false, reason: "suspended" } }]);
  });

  it("staff-created company gets a custom subscription and an owner invitation", async () => {
    const admin = await staff();
    const owner = await newUser();
    const ver = await one("select current_version_id from plans where code='enterprise'");
    const [r] = await as(admin.id, (q) => q("select admin_create_company('{\"name\":\"Big Corp\"}',$1,$2,'annual','assigned',50000000,now()+interval '1 year','PO 1') id", [owner.email, ver]));
    const token = await one("select payload->>'token' from email_outbox where recipient=$1", [owner.email]);
    await as(owner.id, (q) => q("select accept_invitation($1)", [token]));
    await addBrand(owner.id, r!.id);
    expect(await as(owner.id, (q) => q("select amount_minor from subscriptions where tenant_id=$1", [r!.id]))).toEqual([{ amount_minor: 50000000 }]);
  });
});

it("plan edits create a new version and leave existing customers on theirs", async () => {
  const admin = await staff();
  const code = `t${Date.now()}`;
  const save = (id: string | null, price: number, users: number) => as(admin.id, (q) => q("select admin_save_plan($1,$2,$3,$4) id", [id,
    JSON.stringify({ code, name: "Temp" }), JSON.stringify([{ billing_interval: "monthly", currency: "INR", amount_minor: price }]),
    JSON.stringify([{ feature_key: "users", limit_value: users }, { feature_key: "brands", limit_value: 1 }])]));
  const [{ id }] = await save(null, 100000, 2) as any;
  const u = await newUser();
  const { tenant } = await buy(u.id, { plan: code });
  await save(id, 100000, 2);
  expect(await one("select count(*) from plan_versions where plan_id=$1", [id])).toBe(1);
  await save(id, 200000, 1);
  expect(await one("select count(*) from plan_versions where plan_id=$1", [id])).toBe(2);
  expect(await sql("select s.amount_minor, (select limit_value from app.resolve_entitlements($1) where feature_key='users') l from subscriptions s where tenant_id=$1", [tenant])).toEqual([{ amount_minor: 100000, l: 2 }]);
  await expect(sql("update plan_prices set amount_minor=1 where plan_version_id=(select current_version_id from plans where id=$1)", [id])).rejects.toThrow(/IMMUTABLE/);
  await as(admin.id, (q) => q("select admin_save_plan($1,$2,$3,$4)", [id, JSON.stringify({ name: "Temp", status: "archived" }), JSON.stringify([{ billing_interval: "monthly", currency: "INR", amount_minor: 200000 }]), "[]"]));
});
