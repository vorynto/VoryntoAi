
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ad_looks": {
                  Row: {
                    "day": string,"plan_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"plan_id": string,"tenant_id": string
                  }
                  Update: {
                    "day"?: string,"plan_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_looks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_looks_tenant_id_plan_id_fkey"
      columns: ["tenant_id","plan_id"]
isOneToOne: false
      referencedRelation: "ad_plans"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"ad_plans": {
                  Row: {
                    "brand_id": string,"brief": NonNullable<Json>,"content": NonNullable<Json>,"created_at": string,"created_by": string | null,"daily_budget_minor": number,"design_id": string | null,"details": NonNullable<Json>,"ended_at": string | null,"failure": string | null,"from_day": string,"goal": string,"id": string,"idempotency_key": string,"live_at": string | null,"made_with": string,"name": string,"platform": string,"revision": string,"status": string,"target_cost_minor": number | null,"tenant_id": string,"to_day": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"brief"?: NonNullable<Json>,"content": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"daily_budget_minor": number,"design_id"?: string | null,"details"?: NonNullable<Json>,"ended_at"?: string | null,"failure"?: string | null,"from_day": string,"goal": string,"id"?: string,"idempotency_key": string,"live_at"?: string | null,"made_with"?: string,"name": string,"platform": string,"revision"?: string,"status"?: string,"target_cost_minor"?: number | null,"tenant_id": string,"to_day": string,"updated_at"?: string,"url"?: string
                  }
                  Update: {
                    "brand_id"?: string,"brief"?: NonNullable<Json>,"content"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"daily_budget_minor"?: number,"design_id"?: string | null,"details"?: NonNullable<Json>,"ended_at"?: string | null,"failure"?: string | null,"from_day"?: string,"goal"?: string,"id"?: string,"idempotency_key"?: string,"live_at"?: string | null,"made_with"?: string,"name"?: string,"platform"?: string,"revision"?: string,"status"?: string,"target_cost_minor"?: number | null,"tenant_id"?: string,"to_day"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_plans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_plans_design_id_fkey"
      columns: ["design_id"]
isOneToOne: false
      referencedRelation: "designs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_plans_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ad_plans_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"ad_spend": {
                  Row: {
                    "amount_minor": number,"brand_id": string,"campaign": string,"clicks": number | null,"created_at": string,"created_by": string | null,"from_day": string,"id": string,"impressions": number | null,"plan_id": string | null,"results": number | null,"source": string,"tenant_id": string,"to_day": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"brand_id": string,"campaign"?: string,"clicks"?: number | null,"created_at"?: string,"created_by"?: string | null,"from_day": string,"id"?: string,"impressions"?: number | null,"plan_id"?: string | null,"results"?: number | null,"source": string,"tenant_id": string,"to_day": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"brand_id"?: string,"campaign"?: string,"clicks"?: number | null,"created_at"?: string,"created_by"?: string | null,"from_day"?: string,"id"?: string,"impressions"?: number | null,"plan_id"?: string | null,"results"?: number | null,"source"?: string,"tenant_id"?: string,"to_day"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_spend_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_spend_plan_fkey"
      columns: ["tenant_id","plan_id"]
isOneToOne: false
      referencedRelation: "ad_plans"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ad_spend_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ad_spend_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"addons": {
                  Row: {
                    "amount_minor": number,"billing": string,"code": string,"currency": string,"description": string,"display_order": number,"feature_key": string,"id": string,"name": string,"status": string,"units": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"billing": string,"code": string,"currency"?: string,"description"?: string,"display_order"?: number,"feature_key": string,"id"?: string,"name": string,"status"?: string,"units"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"billing"?: string,"code"?: string,"currency"?: string,"description"?: string,"display_order"?: number,"feature_key"?: string,"id"?: string,"name"?: string,"status"?: string,"units"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "addons_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    }
                  ]
                },"ai_agents": {
                  Row: {
                    "description": string,"is_enabled": boolean,"key": string,"kinds": (string)[],"name": string,"sort_order": number,"updated_at": string,"updated_by": string | null,"without_it": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"is_enabled"?: boolean,"key": string,"kinds": (string)[],"name": string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"without_it": string
                  }
                  Update: {
                    "description"?: string,"is_enabled"?: boolean,"key"?: string,"kinds"?: (string)[],"name"?: string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"without_it"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_agents_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_jobs": {
                  Row: {
                    "attempts": number,"brand_id": string | null,"created_at": string,"created_by": string | null,"entity_id": string,"error": string | null,"finished_at": string | null,"id": string,"idempotency_key": string,"input": NonNullable<Json>,"kind": string,"lock_token": string | null,"locked_by": string | null,"locked_until": string | null,"max_attempts": number,"reservation_id": string | null,"run_after": string,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"entity_id": string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"idempotency_key": string,"input"?: NonNullable<Json>,"kind": string,"lock_token"?: string | null,"locked_by"?: string | null,"locked_until"?: string | null,"max_attempts"?: number,"reservation_id"?: string | null,"run_after"?: string,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "attempts"?: number,"brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"entity_id"?: string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"idempotency_key"?: string,"input"?: NonNullable<Json>,"kind"?: string,"lock_token"?: string | null,"locked_by"?: string | null,"locked_until"?: string | null,"max_attempts"?: number,"reservation_id"?: string | null,"run_after"?: string,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_jobs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_providers": {
                  Row: {
                    "daily_budget_micros": number | null,"input_price_micros": number,"is_enabled": boolean,"is_external": boolean,"key": string,"kind": string,"model": string,"name": string,"output_price_micros": number,"priority": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "daily_budget_micros"?: number | null,"input_price_micros"?: number,"is_enabled"?: boolean,"is_external": boolean,"key": string,"kind": string,"model"?: string,"name": string,"output_price_micros"?: number,"priority"?: number,"updated_at"?: string
                  }
                  Update: {
                    "daily_budget_micros"?: number | null,"input_price_micros"?: number,"is_enabled"?: boolean,"is_external"?: boolean,"key"?: string,"kind"?: string,"model"?: string,"name"?: string,"output_price_micros"?: number,"priority"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_runs": {
                  Row: {
                    "agent": string,"cost_micros": number,"created_at": string,"error": string | null,"id": number,"input_tokens": number,"job_id": string | null,"latency_ms": number,"model": string,"output_tokens": number,"provider": string,"status": string,"task": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent": string,"cost_micros"?: number,"created_at"?: string,"error"?: string | null,"id"?: never,"input_tokens"?: number,"job_id"?: string | null,"latency_ms"?: number,"model"?: string,"output_tokens"?: number,"provider": string,"status": string,"task": string,"tenant_id": string
                  }
                  Update: {
                    "agent"?: string,"cost_micros"?: number,"created_at"?: string,"error"?: string | null,"id"?: never,"input_tokens"?: number,"job_id"?: string | null,"latency_ms"?: number,"model"?: string,"output_tokens"?: number,"provider"?: string,"status"?: string,"task"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_runs_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "ai_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_runs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_workers": {
                  Row: {
                    "configured_providers": (string)[],"last_seen_at": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "configured_providers"?: (string)[],"last_seen_at"?: string,"name": string
                  }
                  Update: {
                    "configured_providers"?: (string)[],"last_seen_at"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"appointments": {
                  Row: {
                    "brand_id": string,"cancel_reason": string,"cancelled_by": string | null,"created_at": string,"created_by": string | null,"email": string,"ends_at": string,"host_id": string | null,"host_reminded_at": string | null,"id": string,"lead_id": string,"name": string,"note": string,"page_id": string | null,"phone": string,"place": string,"place_kind": string,"reminded_at": string | null,"set_at": string,"starts_at": string,"status": string,"tell_customer": boolean,"tenant_id": string,"title": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"cancel_reason"?: string,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"ends_at": string,"host_id"?: string | null,"host_reminded_at"?: string | null,"id"?: string,"lead_id": string,"name": string,"note"?: string,"page_id"?: string | null,"phone"?: string,"place"?: string,"place_kind": string,"reminded_at"?: string | null,"set_at"?: string,"starts_at": string,"status"?: string,"tell_customer"?: boolean,"tenant_id": string,"title": string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"cancel_reason"?: string,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"ends_at"?: string,"host_id"?: string | null,"host_reminded_at"?: string | null,"id"?: string,"lead_id"?: string,"name"?: string,"note"?: string,"page_id"?: string | null,"phone"?: string,"place"?: string,"place_kind"?: string,"reminded_at"?: string | null,"set_at"?: string,"starts_at"?: string,"status"?: string,"tell_customer"?: boolean,"tenant_id"?: string,"title"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "booking_pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "appointments_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"approvals": {
                  Row: {
                    "brand_id": string,"decided_at": string | null,"decided_by": string | null,"decided_by_autopilot": boolean,"decision_note": string,"entity_id": string,"entity_type": string,"id": string,"note": string,"requested_at": string,"requested_by": string | null,"sent_by_autopilot": boolean,"status": string,"tenant_id": string,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decided_by_autopilot"?: boolean,"decision_note"?: string,"entity_id": string,"entity_type": string,"id"?: string,"note"?: string,"requested_at"?: string,"requested_by"?: string | null,"sent_by_autopilot"?: boolean,"status"?: string,"tenant_id": string,"title": string,"version_id": string
                  }
                  Update: {
                    "brand_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decided_by_autopilot"?: boolean,"decision_note"?: string,"entity_id"?: string,"entity_type"?: string,"id"?: string,"note"?: string,"requested_at"?: string,"requested_by"?: string | null,"sent_by_autopilot"?: boolean,"status"?: string,"tenant_id"?: string,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "approvals_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approvals_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approvals_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "approvals_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_type": string,"actor_user_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": number,"metadata": NonNullable<Json>,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_type"?: string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: never,"metadata"?: NonNullable<Json>,"tenant_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_type"?: string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"tenant_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"automation_runs": {
                  Row: {
                    "automation_id": string,"event_key": string,"finished_at": string | null,"id": string,"lead_id": string | null,"log": NonNullable<Json>,"resume_at": string | null,"started_at": string,"status": string,"step": number,"tenant_id": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "automation_id": string,"event_key": string,"finished_at"?: string | null,"id"?: string,"lead_id"?: string | null,"log"?: NonNullable<Json>,"resume_at"?: string | null,"started_at"?: string,"status"?: string,"step"?: number,"tenant_id": string,"version_id": string
                  }
                  Update: {
                    "automation_id"?: string,"event_key"?: string,"finished_at"?: string | null,"id"?: string,"lead_id"?: string | null,"log"?: NonNullable<Json>,"resume_at"?: string | null,"started_at"?: string,"status"?: string,"step"?: number,"tenant_id"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_runs_tenant_id_automation_id_fkey"
      columns: ["tenant_id","automation_id"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "automation_runs_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "automation_runs_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "automation_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"automation_versions": {
                  Row: {
                    "automation_id": string,"brand_id": string | null,"config": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"number": number,"steps": NonNullable<Json>,"tenant_id": string,"trigger": string
                  }
                  ComputedFields: never
                  Insert: {
                    "automation_id": string,"brand_id"?: string | null,"config": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"number": number,"steps": NonNullable<Json>,"tenant_id": string,"trigger": string
                  }
                  Update: {
                    "automation_id"?: string,"brand_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"number"?: number,"steps"?: NonNullable<Json>,"tenant_id"?: string,"trigger"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automation_versions_tenant_id_automation_id_fkey"
      columns: ["tenant_id","automation_id"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"automations": {
                  Row: {
                    "brand_id": string | null,"config": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"is_on": boolean,"live_version_id": string | null,"name": string,"steps": NonNullable<Json>,"tenant_id": string,"trigger": string,"turned_on_at": string | null,"turned_on_by": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_on"?: boolean,"live_version_id"?: string | null,"name": string,"steps"?: NonNullable<Json>,"tenant_id": string,"trigger": string,"turned_on_at"?: string | null,"turned_on_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "brand_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_on"?: boolean,"live_version_id"?: string | null,"name"?: string,"steps"?: NonNullable<Json>,"tenant_id"?: string,"trigger"?: string,"turned_on_at"?: string | null,"turned_on_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "automations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automations_live_version_id_fkey"
      columns: ["live_version_id"]
isOneToOne: false
      referencedRelation: "automation_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automations_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "automations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automations_turned_on_by_fkey"
      columns: ["turned_on_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"autopay_charges": {
                  Row: {
                    "amount_minor": number,"charge_after": string,"created_at": string,"currency": string,"done_at": string | null,"failure": string | null,"id": string,"mandate_id": string,"order_id": string | null,"period_end": string,"sent_at": string | null,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"charge_after": string,"created_at"?: string,"currency": string,"done_at"?: string | null,"failure"?: string | null,"id"?: string,"mandate_id": string,"order_id"?: string | null,"period_end": string,"sent_at"?: string | null,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "amount_minor"?: number,"charge_after"?: string,"created_at"?: string,"currency"?: string,"done_at"?: string | null,"failure"?: string | null,"id"?: string,"mandate_id"?: string,"order_id"?: string | null,"period_end"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "autopay_charges_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "autopay_charges_tenant_id_mandate_id_fkey"
      columns: ["tenant_id","mandate_id"]
isOneToOne: false
      referencedRelation: "autopay_mandates"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"autopay_mandates": {
                  Row: {
                    "approval_order_id": string | null,"approval_payment_id": string | null,"approval_returned": boolean,"approved_at": string | null,"billing": NonNullable<Json>,"cleared": boolean,"created_at": string,"currency": string,"customer_ref": string | null,"id": string,"label": string | null,"limit_minor": number,"phone": string,"provider": string,"status": string,"stop_reason": string | null,"stopped_at": string | null,"tenant_id": string,"token_ref": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_order_id"?: string | null,"approval_payment_id"?: string | null,"approval_returned"?: boolean,"approved_at"?: string | null,"billing": NonNullable<Json>,"cleared"?: boolean,"created_at"?: string,"currency": string,"customer_ref"?: string | null,"id"?: string,"label"?: string | null,"limit_minor": number,"phone": string,"provider": string,"status"?: string,"stop_reason"?: string | null,"stopped_at"?: string | null,"tenant_id": string,"token_ref"?: string | null,"user_id": string
                  }
                  Update: {
                    "approval_order_id"?: string | null,"approval_payment_id"?: string | null,"approval_returned"?: boolean,"approved_at"?: string | null,"billing"?: NonNullable<Json>,"cleared"?: boolean,"created_at"?: string,"currency"?: string,"customer_ref"?: string | null,"id"?: string,"label"?: string | null,"limit_minor"?: number,"phone"?: string,"provider"?: string,"status"?: string,"stop_reason"?: string | null,"stopped_at"?: string | null,"tenant_id"?: string,"token_ref"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "autopay_mandates_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "autopay_mandates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"autopilots": {
                  Row: {
                    "about": string,"approves": boolean,"at_time": string,"blocked_words": (string)[],"brand_id": string,"channels": (string)[],"checked_at": string | null,"created_at": string,"details": NonNullable<Json>,"id": string,"is_on": boolean,"language": string,"planned_to": string | null,"stopped_why": string | null,"tenant_id": string,"turned_on_at": string | null,"turned_on_by": string | null,"updated_at": string,"use_photos": boolean,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "about": string,"approves"?: boolean,"at_time": string,"blocked_words"?: (string)[],"brand_id": string,"channels": (string)[],"checked_at"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"is_on"?: boolean,"language": string,"planned_to"?: string | null,"stopped_why"?: string | null,"tenant_id": string,"turned_on_at"?: string | null,"turned_on_by"?: string | null,"updated_at"?: string,"use_photos"?: boolean,"weekdays": (number)[]
                  }
                  Update: {
                    "about"?: string,"approves"?: boolean,"at_time"?: string,"blocked_words"?: (string)[],"brand_id"?: string,"channels"?: (string)[],"checked_at"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"is_on"?: boolean,"language"?: string,"planned_to"?: string | null,"stopped_why"?: string | null,"tenant_id"?: string,"turned_on_at"?: string | null,"turned_on_by"?: string | null,"updated_at"?: string,"use_photos"?: boolean,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "autopilots_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "autopilots_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "autopilots_turned_on_by_fkey"
      columns: ["turned_on_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_webhook_events": {
                  Row: {
                    "attempts": number,"error": string | null,"event_id": string,"event_type": string,"id": string,"payload": NonNullable<Json>,"processed_at": string | null,"provider": string,"received_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"error"?: string | null,"event_id": string,"event_type": string,"id"?: string,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider": string,"received_at"?: string,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"error"?: string | null,"event_id"?: string,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"booking_days_off": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_day": string,"id": string,"reason": string,"tenant_id": string,"to_day": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_day": string,"id"?: string,"reason"?: string,"tenant_id": string,"to_day": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_day"?: string,"id"?: string,"reason"?: string,"tenant_id"?: string,"to_day"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_days_off_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_days_off_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_days_off_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_hosts": {
                  Row: {
                    "page_id": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "page_id": string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "page_id"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_hosts_tenant_id_page_id_fkey"
      columns: ["tenant_id","page_id"]
isOneToOne: false
      referencedRelation: "booking_pages"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "booking_hosts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_pages": {
                  Row: {
                    "brand_id": string,"created_at": string,"created_by": string | null,"days_ahead": number,"gap_minutes": number,"hours": NonNullable<Json>,"id": string,"intro": string,"is_open": boolean,"minutes": number,"notice_hours": number,"place": string,"place_kind": string,"stage_id": string | null,"tenant_id": string,"title": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"created_by"?: string | null,"days_ahead"?: number,"gap_minutes"?: number,"hours": NonNullable<Json>,"id"?: string,"intro"?: string,"is_open"?: boolean,"minutes": number,"notice_hours"?: number,"place"?: string,"place_kind": string,"stage_id"?: string | null,"tenant_id": string,"title": string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"days_ahead"?: number,"gap_minutes"?: number,"hours"?: NonNullable<Json>,"id"?: string,"intro"?: string,"is_open"?: boolean,"minutes"?: number,"notice_hours"?: number,"place"?: string,"place_kind"?: string,"stage_id"?: string | null,"tenant_id"?: string,"title"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_pages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_pages_stage_id_fkey"
      columns: ["stage_id"]
isOneToOne: false
      referencedRelation: "lead_stages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_pages_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "booking_pages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_assets": {
                  Row: {
                    "about": string,"brand_id": string,"bytes": number,"created_at": string,"created_by": string | null,"folder_id": string | null,"hash": string | null,"height": number | null,"id": string,"kind": string,"mime": string,"name": string,"rights": string,"rights_note": string,"rights_until": string | null,"status": string,"storage_path": string,"tags": (string)[],"tenant_id": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string,"brand_id": string,"bytes": number,"created_at"?: string,"created_by"?: string | null,"folder_id"?: string | null,"hash"?: string | null,"height"?: number | null,"id"?: string,"kind": string,"mime": string,"name": string,"rights"?: string,"rights_note"?: string,"rights_until"?: string | null,"status"?: string,"storage_path"?: never,"tags"?: (string)[],"tenant_id": string,"width"?: number | null
                  }
                  Update: {
                    "about"?: string,"brand_id"?: string,"bytes"?: number,"created_at"?: string,"created_by"?: string | null,"folder_id"?: string | null,"hash"?: string | null,"height"?: number | null,"id"?: string,"kind"?: string,"mime"?: string,"name"?: string,"rights"?: string,"rights_note"?: string,"rights_until"?: string | null,"status"?: string,"storage_path"?: never,"tags"?: (string)[],"tenant_id"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_assets_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "brand_assets_tenant_id_brand_id_folder_id_fkey"
      columns: ["tenant_id","brand_id","folder_id"]
isOneToOne: false
      referencedRelation: "media_folders"
      referencedColumns: ["tenant_id","brand_id","id"]
    },{
      foreignKeyName: "brand_assets_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "audience": string,"created_at": string,"created_by": string | null,"description": string,"id": string,"name": string,"primary_color": string | null,"rules": string,"secondary_color": string | null,"sells": string,"status": string,"strengths": string,"tenant_id": string,"tone_of_voice": string,"updated_at": string,"website": string | null,"words_to_avoid": string,"words_to_use": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name": string,"primary_color"?: string | null,"rules"?: string,"secondary_color"?: string | null,"sells"?: string,"status"?: string,"strengths"?: string,"tenant_id": string,"tone_of_voice"?: string,"updated_at"?: string,"website"?: string | null,"words_to_avoid"?: string,"words_to_use"?: string
                  }
                  Update: {
                    "audience"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name"?: string,"primary_color"?: string | null,"rules"?: string,"secondary_color"?: string | null,"sells"?: string,"status"?: string,"strengths"?: string,"tenant_id"?: string,"tone_of_voice"?: string,"updated_at"?: string,"website"?: string | null,"words_to_avoid"?: string,"words_to_use"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brands_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brands_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_entries": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"created_by": string | null,"from_day": string,"id": string,"kind": string,"notes": string,"tenant_id": string,"title": string,"to_day": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"from_day": string,"id"?: string,"kind": string,"notes"?: string,"tenant_id": string,"title": string,"to_day": string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"from_day"?: string,"id"?: string,"kind"?: string,"notes"?: string,"tenant_id"?: string,"title"?: string,"to_day"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_entries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_entries_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "calendar_entries_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"command_steps": {
                  Row: {
                    "command_id": string,"decided_at": string | null,"decided_by": string | null,"details": NonNullable<Json>,"error": string | null,"id": string,"kind": string,"position": number,"result_id": string | null,"status": string,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "command_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"details"?: NonNullable<Json>,"error"?: string | null,"id"?: string,"kind": string,"position": number,"result_id"?: string | null,"status"?: string,"tenant_id": string,"title": string
                  }
                  Update: {
                    "command_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"details"?: NonNullable<Json>,"error"?: string | null,"id"?: string,"kind"?: string,"position"?: number,"result_id"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "command_steps_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "command_steps_tenant_id_command_id_fkey"
      columns: ["tenant_id","command_id"]
isOneToOne: false
      referencedRelation: "commands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "command_steps_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"commands": {
                  Row: {
                    "brand_id": string,"created_at": string,"created_by": string | null,"elsewhere": (string)[],"fact_ids": (string)[],"failure": string | null,"id": string,"made_with": string,"reply": string,"request": string,"status": string,"tenant_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"created_by"?: string | null,"elsewhere"?: (string)[],"fact_ids"?: (string)[],"failure"?: string | null,"id"?: string,"made_with"?: string,"reply"?: string,"request": string,"status"?: string,"tenant_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"elsewhere"?: (string)[],"fact_ids"?: (string)[],"failure"?: string | null,"id"?: string,"made_with"?: string,"reply"?: string,"request"?: string,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "commands_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commands_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "commands_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"consent_records": {
                  Row: {
                    "accepted_at": string,"document": string,"id": number,"ip": unknown,"user_agent": string | null,"user_id": string | null,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"document": string,"id"?: never,"ip"?: unknown,"user_agent"?: string | null,"user_id"?: string | null,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"document"?: string,"id"?: never,"ip"?: unknown,"user_agent"?: string | null,"user_id"?: string | null,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"order_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"order_id": string,"tenant_id": string
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"order_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "amount_off_minor": number | null,"code": string,"created_at": string,"currency": string,"id": string,"is_active": boolean,"max_redemptions": number | null,"percent_off": number | null,"plan_codes": (string)[] | null,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_off_minor"?: number | null,"code": string,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"max_redemptions"?: number | null,"percent_off"?: number | null,"plan_codes"?: (string)[] | null,"valid_until"?: string | null
                  }
                  Update: {
                    "amount_off_minor"?: number | null,"code"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"max_redemptions"?: number | null,"percent_off"?: number | null,"plan_codes"?: (string)[] | null,"valid_until"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"credit_notes": {
                  Row: {
                    "buyer": NonNullable<Json>,"currency": string,"id": string,"invoice_date": string,"invoice_id": string,"invoice_number": string,"issued_at": string,"number": string,"refund_id": string,"seller": NonNullable<Json>,"tax_breakdown": NonNullable<Json>,"tax_minor": number,"taxable_minor": number,"tenant_id": string,"total_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer": NonNullable<Json>,"currency": string,"id"?: string,"invoice_date": string,"invoice_id": string,"invoice_number": string,"issued_at"?: string,"number": string,"refund_id": string,"seller": NonNullable<Json>,"tax_breakdown"?: NonNullable<Json>,"tax_minor": number,"taxable_minor": number,"tenant_id": string,"total_minor": number
                  }
                  Update: {
                    "buyer"?: NonNullable<Json>,"currency"?: string,"id"?: string,"invoice_date"?: string,"invoice_id"?: string,"invoice_number"?: string,"issued_at"?: string,"number"?: string,"refund_id"?: string,"seller"?: NonNullable<Json>,"tax_breakdown"?: NonNullable<Json>,"tax_minor"?: number,"taxable_minor"?: number,"tenant_id"?: string,"total_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_notes_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_refund_id_fkey"
      columns: ["refund_id"]
isOneToOne: true
      referencedRelation: "refunds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"design_versions": {
                  Row: {
                    "asset_ids": (string)[],"batch_id": string | null,"created_at": string,"created_by": string | null,"design_id": string,"document": NonNullable<Json>,"id": string,"made_with": string,"name": string,"number": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_ids"?: (string)[],"batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"design_id": string,"document": NonNullable<Json>,"id"?: string,"made_with"?: string,"name"?: string,"number": number,"tenant_id": string
                  }
                  Update: {
                    "asset_ids"?: (string)[],"batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"design_id"?: string,"document"?: NonNullable<Json>,"id"?: string,"made_with"?: string,"name"?: string,"number"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "design_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_tenant_id_design_id_fkey"
      columns: ["tenant_id","design_id"]
isOneToOne: false
      referencedRelation: "designs"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"designs": {
                  Row: {
                    "approved_version_id": string | null,"brand_id": string,"brief": NonNullable<Json>,"created_at": string,"created_by": string | null,"current_version_id": string | null,"failure": string | null,"format": string,"id": string,"name": string,"size_of": string | null,"size_version_id": string | null,"status": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_version_id"?: string | null,"brand_id": string,"brief": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"failure"?: string | null,"format": string,"id"?: string,"name": string,"size_of"?: string | null,"size_version_id"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_version_id"?: string | null,"brand_id"?: string,"brief"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"failure"?: string | null,"format"?: string,"id"?: string,"name"?: string,"size_of"?: string | null,"size_version_id"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "designs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "designs_id_approved_version_id_fkey"
      columns: ["id","approved_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["design_id","id"]
    },{
      foreignKeyName: "designs_id_current_version_id_fkey"
      columns: ["id","current_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["design_id","id"]
    },{
      foreignKeyName: "designs_size_of_fkey"
      columns: ["tenant_id","size_of"]
isOneToOne: false
      referencedRelation: "designs"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "designs_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "designs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"document_parts": {
                  Row: {
                    "asset_id": string,"body": string,"kept": boolean,"kind": string,"n": number,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"body": string,"kept"?: boolean,"kind": string,"n": number,"tenant_id": string,"title": string
                  }
                  Update: {
                    "asset_id"?: string,"body"?: string,"kept"?: boolean,"kind"?: string,"n"?: number,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_parts_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "knowledge_documents"
      referencedColumns: ["asset_id"]
    },{
      foreignKeyName: "document_parts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"email_blocks": {
                  Row: {
                    "brand_id": string,"created_at": string,"email": string,"reason": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"email": string,"reason": string,"tenant_id": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"email"?: string,"reason"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_blocks_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_blocks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"email_contacts": {
                  Row: {
                    "brand_id": string,"consent_at": string,"consent_by": string | null,"consent_note": string,"consent_source": string,"created_at": string,"email": string,"groups": (string)[],"id": string,"name": string,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"consent_at"?: string,"consent_by"?: string | null,"consent_note": string,"consent_source": string,"created_at"?: string,"email": string,"groups"?: (string)[],"id"?: string,"name"?: string,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "brand_id"?: string,"consent_at"?: string,"consent_by"?: string | null,"consent_note"?: string,"consent_source"?: string,"created_at"?: string,"email"?: string,"groups"?: (string)[],"id"?: string,"name"?: string,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_contacts_consent_by_fkey"
      columns: ["consent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_contacts_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_contacts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"email_messages": {
                  Row: {
                    "attempts": number,"clicked_at": string | null,"complained_at": string | null,"contact_id": string | null,"created_at": string,"email_id": string,"error": string | null,"id": string,"is_test": boolean,"name": string,"recipient": string,"reservation_id": string | null,"send_after": string,"sent_at": string | null,"status": string,"tenant_id": string,"token": string,"unsubscribed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"clicked_at"?: string | null,"complained_at"?: string | null,"contact_id"?: string | null,"created_at"?: string,"email_id": string,"error"?: string | null,"id"?: string,"is_test"?: boolean,"name"?: string,"recipient": string,"reservation_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"token"?: string,"unsubscribed_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"clicked_at"?: string | null,"complained_at"?: string | null,"contact_id"?: string | null,"created_at"?: string,"email_id"?: string,"error"?: string | null,"id"?: string,"is_test"?: boolean,"name"?: string,"recipient"?: string,"reservation_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"token"?: string,"unsubscribed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_messages_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "email_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_messages_tenant_id_email_id_fkey"
      columns: ["tenant_id","email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string,"id": string,"last_error": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"recipient": string,"sent_at": string | null,"status": string,"template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key": string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"recipient": string,"sent_at"?: string | null,"status"?: string,"template": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"recipient"?: string,"sent_at"?: string | null,"status"?: string,"template"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_senders": {
                  Row: {
                    "address": string,"brand_id": string,"from_name": string,"reply_to": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"brand_id": string,"from_name": string,"reply_to": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"brand_id"?: string,"from_name"?: string,"reply_to"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_senders_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_senders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"emails": {
                  Row: {
                    "asset_ids": (string)[],"audience": string,"brand_id": string,"brief": NonNullable<Json>,"content": NonNullable<Json>,"created_at": string,"created_by": string | null,"failure": string | null,"finished_at": string | null,"follow_up": boolean,"id": string,"idempotency_key": string,"made_with": string,"name": string,"preview": string,"reservation_id": string | null,"revision": string,"send_at": string | null,"started_at": string | null,"status": string,"subject": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_ids"?: (string)[],"audience"?: string,"brand_id": string,"brief"?: NonNullable<Json>,"content": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"failure"?: string | null,"finished_at"?: string | null,"follow_up"?: boolean,"id"?: string,"idempotency_key": string,"made_with"?: string,"name": string,"preview"?: string,"reservation_id"?: string | null,"revision"?: string,"send_at"?: string | null,"started_at"?: string | null,"status"?: string,"subject"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "asset_ids"?: (string)[],"audience"?: string,"brand_id"?: string,"brief"?: NonNullable<Json>,"content"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"failure"?: string | null,"finished_at"?: string | null,"follow_up"?: boolean,"id"?: string,"idempotency_key"?: string,"made_with"?: string,"name"?: string,"preview"?: string,"reservation_id"?: string | null,"revision"?: string,"send_at"?: string | null,"started_at"?: string | null,"status"?: string,"subject"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "emails_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emails_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "emails_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"entitlement_overrides": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expires_at": string | null,"feature_key": string,"is_enabled": boolean,"is_unlimited": boolean,"limit_value": number | null,"reason": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"feature_key": string,"is_enabled"?: boolean,"is_unlimited"?: boolean,"limit_value"?: number | null,"reason": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"feature_key"?: string,"is_enabled"?: boolean,"is_unlimited"?: boolean,"limit_value"?: number | null,"reason"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entitlement_overrides_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entitlement_overrides_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "entitlement_overrides_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"features": {
                  Row: {
                    "category": string,"description": string,"key": string,"limit_type": string,"name": string,"release_status": string,"requires_feature": string | null,"sort_order": number,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"description"?: string,"key": string,"limit_type": string,"name": string,"release_status"?: string,"requires_feature"?: string | null,"sort_order"?: number,"unit"?: string
                  }
                  Update: {
                    "category"?: string,"description"?: string,"key"?: string,"limit_type"?: string,"name"?: string,"release_status"?: string,"requires_feature"?: string | null,"sort_order"?: number,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "features_requires_feature_fkey"
      columns: ["requires_feature"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    }
                  ]
                },"help_articles": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"is_published": boolean,"section": string,"slug": string,"sort_order": number,"summary": string,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"section": string,"slug": string,"sort_order"?: number,"summary"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"section"?: string,"slug"?: string,"sort_order"?: number,"summary"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_articles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"help_questions": {
                  Row: {
                    "answer": string,"articles": (string)[],"asked_by": string,"created_at": string,"follows": string | null,"helpful": boolean | null,"id": string,"made_with": string | null,"question": string,"status": string,"tenant_id": string,"ticket_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string,"articles"?: (string)[],"asked_by": string,"created_at"?: string,"follows"?: string | null,"helpful"?: boolean | null,"id"?: string,"made_with"?: string | null,"question": string,"status"?: string,"tenant_id": string,"ticket_id"?: string | null
                  }
                  Update: {
                    "answer"?: string,"articles"?: (string)[],"asked_by"?: string,"created_at"?: string,"follows"?: string | null,"helpful"?: boolean | null,"id"?: string,"made_with"?: string | null,"question"?: string,"status"?: string,"tenant_id"?: string,"ticket_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_questions_asked_by_fkey"
      columns: ["asked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_questions_follows_fkey"
      columns: ["follows"]
isOneToOne: false
      referencedRelation: "help_questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_questions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_questions_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "brand_ids": (string)[] | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"is_owner": boolean,"role_id": string | null,"status": string,"tenant_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_ids"?: (string)[] | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"is_owner"?: boolean,"role_id"?: string | null,"status"?: string,"tenant_id": string,"token_hash": string
                  }
                  Update: {
                    "brand_ids"?: (string)[] | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"is_owner"?: boolean,"role_id"?: string | null,"status"?: string,"tenant_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_tenant_id_role_id_fkey"
      columns: ["tenant_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "buyer": NonNullable<Json>,"currency": string,"discount_minor": number,"id": string,"issued_at": string,"lines": NonNullable<Json>,"number": string,"order_id": string,"seller": NonNullable<Json>,"subtotal_minor": number,"tax_breakdown": NonNullable<Json>,"tax_minor": number,"tenant_id": string,"total_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer": NonNullable<Json>,"currency": string,"discount_minor": number,"id"?: string,"issued_at"?: string,"lines": NonNullable<Json>,"number": string,"order_id": string,"seller": NonNullable<Json>,"subtotal_minor": number,"tax_breakdown"?: NonNullable<Json>,"tax_minor": number,"tenant_id": string,"total_minor": number
                  }
                  Update: {
                    "buyer"?: NonNullable<Json>,"currency"?: string,"discount_minor"?: number,"id"?: string,"issued_at"?: string,"lines"?: NonNullable<Json>,"number"?: string,"order_id"?: string,"seller"?: NonNullable<Json>,"subtotal_minor"?: number,"tax_breakdown"?: NonNullable<Json>,"tax_minor"?: number,"tenant_id"?: string,"total_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_documents": {
                  Row: {
                    "asked_by": string | null,"asset_id": string,"brand_id": string,"created_at": string,"failure": string,"notes": (string)[],"status": string,"tenant_id": string,"tries": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asked_by"?: string | null,"asset_id": string,"brand_id": string,"created_at"?: string,"failure"?: string,"notes"?: (string)[],"status"?: string,"tenant_id": string,"tries"?: number,"updated_at"?: string
                  }
                  Update: {
                    "asked_by"?: string | null,"asset_id"?: string,"brand_id"?: string,"created_at"?: string,"failure"?: string,"notes"?: (string)[],"status"?: string,"tenant_id"?: string,"tries"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_documents_asked_by_fkey"
      columns: ["asked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_documents_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: true
      referencedRelation: "brand_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_documents_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "knowledge_documents_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_facts": {
                  Row: {
                    "body": string,"brand_id": string | null,"checked_at": string,"created_at": string,"created_by": string | null,"document_id": string | null,"id": string,"kind": string,"source": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null,"words": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"brand_id"?: string | null,"checked_at"?: string,"created_at"?: string,"created_by"?: string | null,"document_id"?: string | null,"id"?: string,"kind": string,"source"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"words"?: never
                  }
                  Update: {
                    "body"?: string,"brand_id"?: string | null,"checked_at"?: string,"created_at"?: string,"created_by"?: string | null,"document_id"?: string | null,"id"?: string,"kind"?: string,"source"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"words"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_facts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_facts_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "knowledge_documents"
      referencedColumns: ["asset_id"]
    },{
      foreignKeyName: "knowledge_facts_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "knowledge_facts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_facts_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_page_days": {
                  Row: {
                    "clicks": number,"day": string,"enquiries": number,"page_id": string,"tenant_id": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clicks"?: number,"day": string,"enquiries"?: number,"page_id": string,"tenant_id": string,"views"?: number
                  }
                  Update: {
                    "clicks"?: number,"day"?: string,"enquiries"?: number,"page_id"?: string,"tenant_id"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_page_days_tenant_id_page_id_fkey"
      columns: ["tenant_id","page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"landing_page_tests": {
                  Row: {
                    "clicks_a": number,"clicks_b": number,"draft_b": number,"ended_at": string | null,"enquiries_a": number,"enquiries_b": number,"id": string,"page_id": string,"started_at": string,"started_by": string | null,"status": string,"tenant_id": string,"version_a": string | null,"version_b": string | null,"views_a": number,"views_b": number,"winner": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clicks_a"?: number,"clicks_b"?: number,"draft_b": number,"ended_at"?: string | null,"enquiries_a"?: number,"enquiries_b"?: number,"id"?: string,"page_id": string,"started_at"?: string,"started_by"?: string | null,"status"?: string,"tenant_id": string,"version_a"?: string | null,"version_b"?: string | null,"views_a"?: number,"views_b"?: number,"winner"?: string | null
                  }
                  Update: {
                    "clicks_a"?: number,"clicks_b"?: number,"draft_b"?: number,"ended_at"?: string | null,"enquiries_a"?: number,"enquiries_b"?: number,"id"?: string,"page_id"?: string,"started_at"?: string,"started_by"?: string | null,"status"?: string,"tenant_id"?: string,"version_a"?: string | null,"version_b"?: string | null,"views_a"?: number,"views_b"?: number,"winner"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_page_tests_started_by_fkey"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_page_tests_tenant_id_page_id_fkey"
      columns: ["tenant_id","page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "landing_page_tests_version_a_fkey"
      columns: ["version_a"]
isOneToOne: false
      referencedRelation: "landing_page_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_page_tests_version_b_fkey"
      columns: ["version_b"]
isOneToOne: false
      referencedRelation: "landing_page_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_page_versions": {
                  Row: {
                    "asset_ids": (string)[],"content": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"number": number,"page_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_ids"?: (string)[],"content": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"number": number,"page_id": string,"tenant_id": string
                  }
                  Update: {
                    "asset_ids"?: (string)[],"content"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"number"?: number,"page_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_page_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_page_versions_tenant_id_page_id_fkey"
      columns: ["tenant_id","page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"landing_pages": {
                  Row: {
                    "asset_ids": (string)[],"blocked_at": string | null,"blocked_note": string | null,"brand_id": string,"created_at": string,"created_by": string | null,"draft": NonNullable<Json>,"id": string,"name": string,"published_at": string | null,"published_draft": number | null,"published_version_id": string | null,"slug": string,"tenant_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_ids"?: (string)[],"blocked_at"?: string | null,"blocked_note"?: string | null,"brand_id": string,"created_at"?: string,"created_by"?: string | null,"draft": NonNullable<Json>,"id"?: string,"name": string,"published_at"?: string | null,"published_draft"?: number | null,"published_version_id"?: string | null,"slug": string,"tenant_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "asset_ids"?: (string)[],"blocked_at"?: string | null,"blocked_note"?: string | null,"brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"draft"?: NonNullable<Json>,"id"?: string,"name"?: string,"published_at"?: string | null,"published_draft"?: number | null,"published_version_id"?: string | null,"slug"?: string,"tenant_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_pages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_pages_id_published_version_id_fkey"
      columns: ["id","published_version_id"]
isOneToOne: false
      referencedRelation: "landing_page_versions"
      referencedColumns: ["page_id","id"]
    },{
      foreignKeyName: "landing_pages_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "landing_pages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "actor_user_id": string | null,"body": string,"created_at": string,"id": number,"kind": string,"lead_id": string,"meta": NonNullable<Json>,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: never,"kind": string,"lead_id": string,"meta"?: NonNullable<Json>,"tenant_id": string
                  }
                  Update: {
                    "actor_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: never,"kind"?: string,"lead_id"?: string,"meta"?: NonNullable<Json>,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_fetches": {
                  Row: {
                    "attempts": number,"created_at": string,"error": string | null,"external_id": string,"lock": string | null,"next_at": string,"source_id": string,"state": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"error"?: string | null,"external_id": string,"lock"?: string | null,"next_at"?: string,"source_id": string,"state"?: string,"tenant_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"error"?: string | null,"external_id"?: string,"lock"?: string | null,"next_at"?: string,"source_id"?: string,"state"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_fetches_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_forms": {
                  Row: {
                    "assigned_to": string | null,"brand_id": string,"created_at": string,"created_by": string | null,"id": string,"intro": string,"is_open": boolean,"options": (string)[],"tenant_id": string,"thanks": string,"title": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"brand_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string,"is_open"?: boolean,"options"?: (string)[],"tenant_id": string,"thanks"?: string,"title": string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"intro"?: string,"is_open"?: boolean,"options"?: (string)[],"tenant_id"?: string,"thanks"?: string,"title"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_forms_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_forms_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_forms_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_forms_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_receipts": {
                  Row: {
                    "created_at": string,"external_id": string,"lead_id": string | null,"source_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"external_id": string,"lead_id"?: string | null,"source_id": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"external_id"?: string,"lead_id"?: string | null,"source_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_receipts_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_receipts_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_rotation": {
                  Row: {
                    "last_assigned_at": string | null,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_assigned_at"?: string | null,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "last_assigned_at"?: string | null,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_rotation_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_rotation_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_rule_people": {
                  Row: {
                    "last_assigned_at": string | null,"rule_id": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_assigned_at"?: string | null,"rule_id": string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "last_assigned_at"?: string | null,"rule_id"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_rule_people_tenant_id_rule_id_fkey"
      columns: ["tenant_id","rule_id"]
isOneToOne: false
      referencedRelation: "lead_rules"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_rule_people_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_rules": {
                  Row: {
                    "brand_id": string | null,"campaign_keys": (string)[],"campaigns": (string)[],"cities": (string)[],"city_keys": (string)[],"created_at": string,"id": string,"interest_keys": (string)[],"interests": (string)[],"is_on": boolean,"last_used_at": string | null,"name": string,"position": number,"sources": (string)[],"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"campaign_keys"?: (string)[],"campaigns"?: (string)[],"cities"?: (string)[],"city_keys"?: (string)[],"created_at"?: string,"id"?: string,"interest_keys"?: (string)[],"interests"?: (string)[],"is_on"?: boolean,"last_used_at"?: string | null,"name": string,"position": number,"sources"?: (string)[],"tenant_id": string
                  }
                  Update: {
                    "brand_id"?: string | null,"campaign_keys"?: (string)[],"campaigns"?: (string)[],"cities"?: (string)[],"city_keys"?: (string)[],"created_at"?: string,"id"?: string,"interest_keys"?: (string)[],"interests"?: (string)[],"is_on"?: boolean,"last_used_at"?: string | null,"name"?: string,"position"?: number,"sources"?: (string)[],"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_rules_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_rules_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_scores": {
                  Row: {
                    "lead_id": string,"score": number,"scored_at": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "lead_id": string,"score": number,"scored_at"?: string,"tenant_id": string
                  }
                  Update: {
                    "lead_id"?: string,"score"?: number,"scored_at"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_scores_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: true
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_sources": {
                  Row: {
                    "account_id": string | null,"assigned_to": string | null,"brand_id": string,"created_at": string,"created_by": string | null,"id": string,"is_open": boolean,"key_end": string,"key_hash": string,"kind": string,"last_at": string | null,"last_result": string | null,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"assigned_to"?: string | null,"brand_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_open"?: boolean,"key_end": string,"key_hash": string,"kind": string,"last_at"?: string | null,"last_result"?: string | null,"name": string,"tenant_id": string
                  }
                  Update: {
                    "account_id"?: string | null,"assigned_to"?: string | null,"brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_open"?: boolean,"key_end"?: string,"key_hash"?: string,"kind"?: string,"last_at"?: string | null,"last_result"?: string | null,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_sources_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_sources_tenant_id_account_id_fkey"
      columns: ["tenant_id","account_id"]
isOneToOne: false
      referencedRelation: "social_accounts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_sources_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_sources_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_stages": {
                  Row: {
                    "id": string,"kind": string,"name": string,"sort_order": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind"?: string,"name": string,"sort_order": number,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"kind"?: string,"name"?: string,"sort_order"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_stages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "ad": string,"ad_set": string,"assigned_to": string | null,"brand_id": string,"campaign": string,"city": string,"consent": string,"consent_at": string | null,"created_at": string,"created_by": string | null,"email": string,"follow_up_at": string | null,"follow_up_note": string,"form_id": string | null,"id": string,"interest": string,"last_contact_at": string | null,"lost_reason": string,"name": string,"phone": string,"phone_key": string | null,"reminded_at": string | null,"source": string,"stage_changed_at": string,"stage_id": string,"tenant_id": string,"updated_at": string,"utm": NonNullable<Json>,"value_minor": number | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ad"?: string,"ad_set"?: string,"assigned_to"?: string | null,"brand_id": string,"campaign"?: string,"city"?: string,"consent"?: string,"consent_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"follow_up_at"?: string | null,"follow_up_note"?: string,"form_id"?: string | null,"id"?: string,"interest"?: string,"last_contact_at"?: string | null,"lost_reason"?: string,"name": string,"phone"?: string,"phone_key"?: string | null,"reminded_at"?: string | null,"source": string,"stage_changed_at"?: string,"stage_id": string,"tenant_id": string,"updated_at"?: string,"utm"?: NonNullable<Json>,"value_minor"?: number | null,"version"?: number
                  }
                  Update: {
                    "ad"?: string,"ad_set"?: string,"assigned_to"?: string | null,"brand_id"?: string,"campaign"?: string,"city"?: string,"consent"?: string,"consent_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"follow_up_at"?: string | null,"follow_up_note"?: string,"form_id"?: string | null,"id"?: string,"interest"?: string,"last_contact_at"?: string | null,"lost_reason"?: string,"name"?: string,"phone"?: string,"phone_key"?: string | null,"reminded_at"?: string | null,"source"?: string,"stage_changed_at"?: string,"stage_id"?: string,"tenant_id"?: string,"updated_at"?: string,"utm"?: NonNullable<Json>,"value_minor"?: number | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_form_id_fkey"
      columns: ["form_id"]
isOneToOne: false
      referencedRelation: "lead_forms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "leads_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_tenant_id_stage_id_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "lead_stages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"media_folders": {
                  Row: {
                    "brand_id": string,"created_at": string,"created_by": string | null,"id": string,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"tenant_id": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_folders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_folders_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "media_folders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"membership_brand_access": {
                  Row: {
                    "brand_id": string,"membership_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"membership_id": string,"tenant_id": string
                  }
                  Update: {
                    "brand_id"?: string,"membership_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_brand_access_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "membership_brand_access_tenant_id_membership_id_fkey"
      columns: ["tenant_id","membership_id"]
isOneToOne: false
      referencedRelation: "tenant_memberships"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"notification_settings": {
                  Row: {
                    "email": boolean,"in_app": boolean,"kind": string,"push": boolean,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email": boolean,"in_app": boolean,"kind": string,"push"?: boolean,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "email"?: boolean,"in_app"?: boolean,"kind"?: string,"push"?: boolean,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"dedupe_key": string,"event": string,"id": number,"kind": string,"lead_id": string | null,"read_at": string | null,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key": string,"event": string,"id"?: never,"kind": string,"lead_id"?: string | null,"read_at"?: string | null,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string,"event"?: string,"id"?: never,"kind"?: string,"lead_id"?: string | null,"read_at"?: string | null,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding_tasks": {
                  Row: {
                    "completed_at": string | null,"description": string,"href": string,"id": string,"key": string,"sort_order": number,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"description"?: string,"href": string,"id"?: string,"key": string,"sort_order"?: number,"tenant_id": string,"title": string
                  }
                  Update: {
                    "completed_at"?: string | null,"description"?: string,"href"?: string,"id"?: string,"key"?: string,"sort_order"?: number,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_tasks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "addon_id": string | null,"billing_details": NonNullable<Json>,"billing_interval": string | null,"company": NonNullable<Json>,"coupon_id": string | null,"created_at": string,"currency": string,"discount_minor": number,"fulfilled_at": string | null,"id": string,"kind": string,"lines": NonNullable<Json>,"paid_at": string | null,"plan_amount_minor": number | null,"plan_version_id": string | null,"provider": string,"provider_order_id": string | null,"quantity": number,"status": string,"subtotal_minor": number,"tax_breakdown": NonNullable<Json>,"tax_minor": number,"tenant_id": string | null,"total_minor": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addon_id"?: string | null,"billing_details"?: NonNullable<Json>,"billing_interval"?: string | null,"company"?: NonNullable<Json>,"coupon_id"?: string | null,"created_at"?: string,"currency": string,"discount_minor"?: number,"fulfilled_at"?: string | null,"id"?: string,"kind": string,"lines"?: NonNullable<Json>,"paid_at"?: string | null,"plan_amount_minor"?: number | null,"plan_version_id"?: string | null,"provider": string,"provider_order_id"?: string | null,"quantity"?: number,"status"?: string,"subtotal_minor": number,"tax_breakdown"?: NonNullable<Json>,"tax_minor"?: number,"tenant_id"?: string | null,"total_minor": number,"user_id": string
                  }
                  Update: {
                    "addon_id"?: string | null,"billing_details"?: NonNullable<Json>,"billing_interval"?: string | null,"company"?: NonNullable<Json>,"coupon_id"?: string | null,"created_at"?: string,"currency"?: string,"discount_minor"?: number,"fulfilled_at"?: string | null,"id"?: string,"kind"?: string,"lines"?: NonNullable<Json>,"paid_at"?: string | null,"plan_amount_minor"?: number | null,"plan_version_id"?: string | null,"provider"?: string,"provider_order_id"?: string | null,"quantity"?: number,"status"?: string,"subtotal_minor"?: number,"tax_breakdown"?: NonNullable<Json>,"tax_minor"?: number,"tenant_id"?: string | null,"total_minor"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_addon_id_fkey"
      columns: ["addon_id"]
isOneToOne: false
      referencedRelation: "addons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_plan_version_id_fkey"
      columns: ["plan_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"page_domains": {
                  Row: {
                    "brand_id": string,"checked_at": string | null,"created_at": string,"created_by": string | null,"home_page_id": string | null,"host": string,"id": string,"note": string | null,"proven_at": string | null,"seen_at": string | null,"status": string,"tenant_id": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"checked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"home_page_id"?: string | null,"host": string,"id"?: string,"note"?: string | null,"proven_at"?: string | null,"seen_at"?: string | null,"status"?: string,"tenant_id": string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"checked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"home_page_id"?: string | null,"host"?: string,"id"?: string,"note"?: string | null,"proven_at"?: string | null,"seen_at"?: string | null,"status"?: string,"tenant_id"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_domains_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_domains_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "page_domains_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_domains_tenant_id_home_page_id_fkey"
      columns: ["tenant_id","home_page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"page_reports": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"details": string,"email": string | null,"id": string,"note": string | null,"page_id": string,"reason": string,"status": string,"tenant_id": string,"version_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"details": string,"email"?: string | null,"id"?: string,"note"?: string | null,"page_id": string,"reason": string,"status"?: string,"tenant_id": string,"version_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"details"?: string,"email"?: string | null,"id"?: string,"note"?: string | null,"page_id"?: string,"reason"?: string,"status"?: string,"tenant_id"?: string,"version_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_reports_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_reports_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_reports_tenant_id_page_id_fkey"
      columns: ["tenant_id","page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_minor": number,"created_at": string,"currency": string,"failure_reason": string | null,"id": string,"method": string | null,"order_id": string,"provider": string,"provider_payment_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"currency": string,"failure_reason"?: string | null,"id"?: string,"method"?: string | null,"order_id": string,"provider": string,"provider_payment_id": string,"status": string
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"currency"?: string,"failure_reason"?: string | null,"id"?: string,"method"?: string | null,"order_id"?: string,"provider"?: string,"provider_payment_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "description": string,"feature_key": string | null,"key": string,"module": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"feature_key"?: string | null,"key": string,"module": string,"sort_order"?: number
                  }
                  Update: {
                    "description"?: string,"feature_key"?: string | null,"key"?: string,"module"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "permissions_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    }
                  ]
                },"plan_entitlements": {
                  Row: {
                    "feature_key": string,"is_unlimited": boolean,"limit_value": number | null,"plan_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "feature_key": string,"is_unlimited"?: boolean,"limit_value"?: number | null,"plan_version_id": string
                  }
                  Update: {
                    "feature_key"?: string,"is_unlimited"?: boolean,"limit_value"?: number | null,"plan_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_entitlements_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "plan_entitlements_plan_version_id_fkey"
      columns: ["plan_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_prices": {
                  Row: {
                    "amount_minor": number,"billing_interval": string,"currency": string,"plan_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"billing_interval": string,"currency"?: string,"plan_version_id": string
                  }
                  Update: {
                    "amount_minor"?: number,"billing_interval"?: string,"currency"?: string,"plan_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_prices_plan_version_id_fkey"
      columns: ["plan_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"plan_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"plan_id": string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"plan_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_versions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "code": string,"created_at": string,"current_version_id": string | null,"description": string,"display_order": number,"id": string,"is_contact_sales": boolean,"is_recommended": boolean,"name": string,"status": string,"trial_days": number,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"current_version_id"?: string | null,"description"?: string,"display_order"?: number,"id"?: string,"is_contact_sales"?: boolean,"is_recommended"?: boolean,"name": string,"status"?: string,"trial_days"?: number,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"current_version_id"?: string | null,"description"?: string,"display_order"?: number,"id"?: string,"is_contact_sales"?: boolean,"is_recommended"?: boolean,"name"?: string,"status"?: string,"trial_days"?: number,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plans_id_current_version_id_fkey"
      columns: ["id","current_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["plan_id","id"]
    }
                  ]
                },"platform_guidance": {
                  Row: {
                    "body": string,"category": string,"created_at": string,"id": string,"is_published": boolean,"sort_order": number,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"category"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"sort_order"?: number,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body"?: string,"category"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"sort_order"?: number,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_guidance_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_role_permissions": {
                  Row: {
                    "permission": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission": string,"role": string
                  }
                  Update: {
                    "permission"?: string,"role"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_settings": {
                  Row: {
                    "is_public": boolean,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "is_public"?: boolean,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "is_public"?: boolean,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"platform_staff": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"playbook_items": {
                  Row: {
                    "body": string,"category": string,"created_at": string,"id": string,"is_published": boolean,"kind": string,"sort_order": number,"source": string,"source_date": string | null,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"category"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"kind": string,"sort_order"?: number,"source"?: string,"source_date"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "body"?: string,"category"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"kind"?: string,"sort_order"?: number,"source"?: string,"source_date"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "playbook_items_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"post_plan_items": {
                  Row: {
                    "at": string,"decided_at": string | null,"decided_by": string | null,"error": string | null,"id": string,"message": string,"objective": string,"offer": string,"plan_id": string,"position": number,"post_id": string | null,"status": string,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at": string,"decided_at"?: string | null,"decided_by"?: string | null,"error"?: string | null,"id"?: string,"message"?: string,"objective"?: string,"offer"?: string,"plan_id": string,"position": number,"post_id"?: string | null,"status"?: string,"tenant_id": string,"title"?: string
                  }
                  Update: {
                    "at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"error"?: string | null,"id"?: string,"message"?: string,"objective"?: string,"offer"?: string,"plan_id"?: string,"position"?: number,"post_id"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_plan_items_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_plan_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_plan_items_tenant_id_plan_id_fkey"
      columns: ["tenant_id","plan_id"]
isOneToOne: false
      referencedRelation: "post_plans"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"post_plans": {
                  Row: {
                    "about": string,"autopilot_id": string | null,"brand_id": string,"channels": (string)[],"created_at": string,"created_by": string | null,"details": NonNullable<Json>,"fact_ids": (string)[],"failure": string | null,"from_day": string,"id": string,"language": string,"made_with": string,"status": string,"tenant_id": string,"to_day": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "about": string,"autopilot_id"?: string | null,"brand_id": string,"channels": (string)[],"created_at"?: string,"created_by"?: string | null,"details"?: NonNullable<Json>,"fact_ids"?: (string)[],"failure"?: string | null,"from_day": string,"id"?: string,"language": string,"made_with"?: string,"status"?: string,"tenant_id": string,"to_day": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "about"?: string,"autopilot_id"?: string | null,"brand_id"?: string,"channels"?: (string)[],"created_at"?: string,"created_by"?: string | null,"details"?: NonNullable<Json>,"fact_ids"?: (string)[],"failure"?: string | null,"from_day"?: string,"id"?: string,"language"?: string,"made_with"?: string,"status"?: string,"tenant_id"?: string,"to_day"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_plans_autopilot_id_fkey"
      columns: ["autopilot_id"]
isOneToOne: false
      referencedRelation: "autopilots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_plans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_plans_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "post_plans_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"projects": {
                  Row: {
                    "brand_id": string,"created_at": string,"created_by": string | null,"description": string,"id": string,"name": string,"status": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name": string,"status"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name"?: string,"status"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "projects_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"push_devices": {
                  Row: {
                    "address": string,"created_at": string,"id": string,"platform": string,"seen_at": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"created_at"?: string,"id"?: string,"platform": string,"seen_at"?: string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "address"?: string,"created_at"?: string,"id"?: string,"platform"?: string,"seen_at"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_devices_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"push_messages": {
                  Row: {
                    "attempts": number,"created_at": string,"data": NonNullable<Json>,"dedupe_key": string,"device_id": string,"error": string | null,"event": string,"id": number,"next_attempt_at": string,"notification_id": number | null,"status": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key": string,"device_id": string,"error"?: string | null,"event": string,"id"?: never,"next_attempt_at"?: string,"notification_id"?: number | null,"status"?: string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string,"device_id"?: string,"error"?: string | null,"event"?: string,"id"?: never,"next_attempt_at"?: string,"notification_id"?: number | null,"status"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_messages_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "push_devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recovery_codes": {
                  Row: {
                    "code_hash": string,"created_at": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"refunds": {
                  Row: {
                    "amount_minor": number,"created_at": string,"created_by": string | null,"currency": string,"done_at": string | null,"failure": string | null,"id": string,"order_id": string,"payment_id": string,"provider": string,"provider_refund_id": string | null,"reason": string,"status": string,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"created_by"?: string | null,"currency": string,"done_at"?: string | null,"failure"?: string | null,"id"?: string,"order_id": string,"payment_id": string,"provider": string,"provider_refund_id"?: string | null,"reason"?: string,"status"?: string,"tenant_id"?: string | null
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"done_at"?: string | null,"failure"?: string | null,"id"?: string,"order_id"?: string,"payment_id"?: string,"provider"?: string,"provider_refund_id"?: string | null,"reason"?: string,"status"?: string,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"report_mails": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"created_by": string | null,"every": string,"hour": number,"id": string,"last_sent_at": string | null,"next_at": string,"readers": (string)[],"tenant_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"every": string,"hour"?: number,"id"?: string,"last_sent_at"?: string | null,"next_at": string,"readers": (string)[],"tenant_id": string,"weekday"?: number
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"every"?: string,"hour"?: number,"id"?: string,"last_sent_at"?: string | null,"next_at"?: string,"readers"?: (string)[],"tenant_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_mails_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_mails_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "report_mails_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_key": string,"role_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_key": string,"role_id": string,"tenant_id": string
                  }
                  Update: {
                    "permission_key"?: string,"role_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "role_permissions_tenant_id_role_id_fkey"
      columns: ["tenant_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"role_templates": {
                  Row: {
                    "key": string,"name": string,"permissions": (string)[],"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"name": string,"permissions": (string)[],"sort_order"?: number
                  }
                  Update: {
                    "key"?: string,"name"?: string,"permissions"?: (string)[],"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"id": string,"is_system": boolean,"key": string | null,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_system"?: boolean,"key"?: string | null,"name": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_system"?: boolean,"key"?: string | null,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"site_checks": {
                  Row: {
                    "answers": NonNullable<Json>,"by_itself": boolean,"created_at": string,"created_by": string | null,"failure": string | null,"finished_at": string | null,"id": string,"known": number,"pages": number,"site_id": string,"status": string,"stopped": string | null,"tenant_id": string,"topics": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"by_itself"?: boolean,"created_at"?: string,"created_by"?: string | null,"failure"?: string | null,"finished_at"?: string | null,"id"?: string,"known"?: number,"pages"?: number,"site_id": string,"status"?: string,"stopped"?: string | null,"tenant_id": string,"topics"?: (string)[]
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"by_itself"?: boolean,"created_at"?: string,"created_by"?: string | null,"failure"?: string | null,"finished_at"?: string | null,"id"?: string,"known"?: number,"pages"?: number,"site_id"?: string,"status"?: string,"stopped"?: string | null,"tenant_id"?: string,"topics"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_checks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "site_checks_tenant_id_site_id_fkey"
      columns: ["tenant_id","site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"site_doc_versions": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"doc_id": string,"saved_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"created_at"?: string,"doc_id": string,"saved_by"?: string | null,"version": number
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"doc_id"?: string,"saved_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_doc_versions_doc_id_fkey"
      columns: ["doc_id"]
isOneToOne: false
      referencedRelation: "site_docs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "site_doc_versions_saved_by_fkey"
      columns: ["saved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_docs": {
                  Row: {
                    "archived": boolean,"created_at": string,"id": string,"kind": string,"live_at": string | null,"live_version": number | null,"published_at": string | null,"slug": string,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"kind": string,"live_at"?: string | null,"live_version"?: number | null,"published_at"?: string | null,"slug": string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"kind"?: string,"live_at"?: string | null,"live_version"?: number | null,"published_at"?: string | null,"slug"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_docs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_files": {
                  Row: {
                    "bytes": number,"created_at": string,"created_by": string | null,"height": number,"id": string,"name": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": number,"created_at"?: string,"created_by"?: string | null,"height": number,"id": string,"name": string,"width": number
                  }
                  Update: {
                    "bytes"?: number,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"name"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_files_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_issue_marks": {
                  Row: {
                    "code": string,"hidden": boolean,"site_id": string,"task_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"hidden"?: boolean,"site_id": string,"task_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "code"?: string,"hidden"?: boolean,"site_id"?: string,"task_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_issue_marks_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "site_issue_marks_tenant_id_site_id_fkey"
      columns: ["tenant_id","site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"site_issues": {
                  Row: {
                    "check_id": string,"code": string,"count": number,"items": NonNullable<Json>,"severity": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "check_id": string,"code": string,"count": number,"items"?: NonNullable<Json>,"severity": string,"tenant_id": string
                  }
                  Update: {
                    "check_id"?: string,"code"?: string,"count"?: number,"items"?: NonNullable<Json>,"severity"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_issues_tenant_id_check_id_fkey"
      columns: ["tenant_id","check_id"]
isOneToOne: false
      referencedRelation: "site_checks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"site_pages": {
                  Row: {
                    "check_id": string,"ms": number,"position": number,"problems": number,"status": number,"tenant_id": string,"title": string,"url": string,"words": number
                  }
                  ComputedFields: never
                  Insert: {
                    "check_id": string,"ms"?: number,"position": number,"problems"?: number,"status": number,"tenant_id": string,"title"?: string,"url": string,"words"?: number
                  }
                  Update: {
                    "check_id"?: string,"ms"?: number,"position"?: number,"problems"?: number,"status"?: number,"tenant_id"?: string,"title"?: string,"url"?: string,"words"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_pages_tenant_id_check_id_fkey"
      columns: ["tenant_id","check_id"]
isOneToOne: false
      referencedRelation: "site_checks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"site_redirects": {
                  Row: {
                    "created_at": string,"from_path": string,"to_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_path": string,"to_path": string
                  }
                  Update: {
                    "created_at"?: string,"from_path"?: string,"to_path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sites": {
                  Row: {
                    "brand_id": string,"confirmed_at": string,"confirmed_by": string | null,"created_at": string,"id": string,"next_check_at": string | null,"repeats": string | null,"repeats_by": string | null,"tenant_id": string,"topics": (string)[],"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"confirmed_at"?: string,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"next_check_at"?: string | null,"repeats"?: string | null,"repeats_by"?: string | null,"tenant_id": string,"topics"?: (string)[],"url": string
                  }
                  Update: {
                    "brand_id"?: string,"confirmed_at"?: string,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"next_check_at"?: string | null,"repeats"?: string | null,"repeats_by"?: string | null,"tenant_id"?: string,"topics"?: (string)[],"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sites_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sites_repeats_by_fkey"
      columns: ["repeats_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sites_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sites_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"social_accounts": {
                  Row: {
                    "account_id": string | null,"brand_id": string,"channel": string,"created_at": string,"created_by": string | null,"id": string,"is_on": boolean,"kind": string,"name": string,"on_since": string,"page_id": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"brand_id": string,"channel": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_on"?: boolean,"kind": string,"name": string,"on_since"?: string,"page_id"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"brand_id"?: string,"channel"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_on"?: boolean,"kind"?: string,"name"?: string,"on_since"?: string,"page_id"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_accounts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_accounts_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "social_accounts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"social_channels": {
                  Row: {
                    "key": string,"max_length": number,"name": string,"needs_media": boolean,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"max_length": number,"name": string,"needs_media"?: boolean,"sort_order": number
                  }
                  Update: {
                    "key"?: string,"max_length"?: number,"name"?: string,"needs_media"?: boolean,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"social_deliveries": {
                  Row: {
                    "attempts": number,"channel": string,"container": string | null,"created_at": string,"error": string | null,"id": string,"lock": string | null,"method": string,"next_at": string | null,"post_id": string,"send_at": string | null,"sending_at": string | null,"settled_at": string | null,"settled_by": string | null,"state": string,"status": string,"tenant_id": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel": string,"container"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"lock"?: string | null,"method"?: string,"next_at"?: string | null,"post_id": string,"send_at"?: string | null,"sending_at"?: string | null,"settled_at"?: string | null,"settled_by"?: string | null,"state"?: string,"status"?: string,"tenant_id": string,"url"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"container"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"lock"?: string | null,"method"?: string,"next_at"?: string | null,"post_id"?: string,"send_at"?: string | null,"sending_at"?: string | null,"settled_at"?: string | null,"settled_by"?: string | null,"state"?: string,"status"?: string,"tenant_id"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_deliveries_channel_fkey"
      columns: ["channel"]
isOneToOne: false
      referencedRelation: "social_channels"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "social_deliveries_settled_by_fkey"
      columns: ["settled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_deliveries_tenant_id_post_id_fkey"
      columns: ["tenant_id","post_id"]
isOneToOne: false
      referencedRelation: "social_posts"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"social_post_versions": {
                  Row: {
                    "asset_id": string | null,"captions": NonNullable<Json>,"created_at": string,"created_by": string | null,"design_id": string | null,"design_version_id": string | null,"id": string,"made_with": string,"number": number,"post_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"captions": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"design_id"?: string | null,"design_version_id"?: string | null,"id"?: string,"made_with"?: string,"number": number,"post_id": string,"tenant_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"captions"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"design_id"?: string | null,"design_version_id"?: string | null,"id"?: string,"made_with"?: string,"number"?: number,"post_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_post_versions_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "brand_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_post_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_post_versions_design_id_design_version_id_fkey"
      columns: ["design_id","design_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["design_id","id"]
    },{
      foreignKeyName: "social_post_versions_tenant_id_post_id_fkey"
      columns: ["tenant_id","post_id"]
isOneToOne: false
      referencedRelation: "social_posts"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"social_posts": {
                  Row: {
                    "autopilot": string | null,"autopilot_id": string | null,"autopilot_why": string | null,"brand_id": string,"brief": NonNullable<Json>,"channels": (string)[],"created_at": string,"created_by": string | null,"current_version_id": string | null,"failure": string | null,"id": string,"reminded_at": string | null,"scheduled_at": string | null,"scheduled_by": string | null,"status": string,"tenant_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "autopilot"?: string | null,"autopilot_id"?: string | null,"autopilot_why"?: string | null,"brand_id": string,"brief"?: NonNullable<Json>,"channels": (string)[],"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"failure"?: string | null,"id"?: string,"reminded_at"?: string | null,"scheduled_at"?: string | null,"scheduled_by"?: string | null,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "autopilot"?: string | null,"autopilot_id"?: string | null,"autopilot_why"?: string | null,"brand_id"?: string,"brief"?: NonNullable<Json>,"channels"?: (string)[],"created_at"?: string,"created_by"?: string | null,"current_version_id"?: string | null,"failure"?: string | null,"id"?: string,"reminded_at"?: string | null,"scheduled_at"?: string | null,"scheduled_by"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_posts_autopilot_id_fkey"
      columns: ["autopilot_id"]
isOneToOne: false
      referencedRelation: "autopilots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_posts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_posts_id_current_version_id_fkey"
      columns: ["id","current_version_id"]
isOneToOne: false
      referencedRelation: "social_post_versions"
      referencedColumns: ["post_id","id"]
    },{
      foreignKeyName: "social_posts_scheduled_by_fkey"
      columns: ["scheduled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_posts_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "social_posts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"strategies": {
                  Row: {
                    "audience": string,"brand_id": string,"budget_minor": number | null,"channels": NonNullable<Json>,"created_at": string,"created_by": string | null,"from_day": string,"goal": string,"id": string,"message": string,"name": string,"notes": string,"status": string,"target_leads": number | null,"target_won": number | null,"tenant_id": string,"to_day": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"brand_id": string,"budget_minor"?: number | null,"channels"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"from_day": string,"goal": string,"id"?: string,"message"?: string,"name": string,"notes"?: string,"status"?: string,"target_leads"?: number | null,"target_won"?: number | null,"tenant_id": string,"to_day": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "audience"?: string,"brand_id"?: string,"budget_minor"?: number | null,"channels"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"from_day"?: string,"goal"?: string,"id"?: string,"message"?: string,"name"?: string,"notes"?: string,"status"?: string,"target_leads"?: number | null,"target_won"?: number | null,"tenant_id"?: string,"to_day"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "strategies_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "strategies_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "strategies_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "strategies_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_addons": {
                  Row: {
                    "addon_id": string,"billing": string,"cancelled_at": string | null,"created_at": string,"expires_at": string | null,"id": string,"order_id": string | null,"quantity": number,"tenant_id": string,"unit_amount_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "addon_id": string,"billing": string,"cancelled_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"order_id"?: string | null,"quantity": number,"tenant_id": string,"unit_amount_minor": number
                  }
                  Update: {
                    "addon_id"?: string,"billing"?: string,"cancelled_at"?: string | null,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"order_id"?: string | null,"quantity"?: number,"tenant_id"?: string,"unit_amount_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscription_addons_addon_id_fkey"
      columns: ["addon_id"]
isOneToOne: false
      referencedRelation: "addons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscription_addons_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscription_addons_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_events": {
                  Row: {
                    "created_at": string,"event": string,"from_status": string | null,"id": number,"metadata": NonNullable<Json>,"subscription_id": string,"tenant_id": string,"to_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event": string,"from_status"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>,"subscription_id": string,"tenant_id": string,"to_status"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event"?: string,"from_status"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>,"subscription_id"?: string,"tenant_id"?: string,"to_status"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "amount_minor": number,"billing_interval": string,"cancel_at_period_end": boolean,"created_at": string,"currency": string,"current_period_end": string,"current_period_start": string,"grace_ends_at": string | null,"id": string,"origin": string,"plan_version_id": string,"scheduled_amount_minor": number | null,"scheduled_interval": string | null,"scheduled_plan_version_id": string | null,"status": string,"tenant_id": string,"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"billing_interval": string,"cancel_at_period_end"?: boolean,"created_at"?: string,"currency"?: string,"current_period_end": string,"current_period_start": string,"grace_ends_at"?: string | null,"id"?: string,"origin": string,"plan_version_id": string,"scheduled_amount_minor"?: number | null,"scheduled_interval"?: string | null,"scheduled_plan_version_id"?: string | null,"status": string,"tenant_id": string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"billing_interval"?: string,"cancel_at_period_end"?: boolean,"created_at"?: string,"currency"?: string,"current_period_end"?: string,"current_period_start"?: string,"grace_ends_at"?: string | null,"id"?: string,"origin"?: string,"plan_version_id"?: string,"scheduled_amount_minor"?: number | null,"scheduled_interval"?: string | null,"scheduled_plan_version_id"?: string | null,"status"?: string,"tenant_id"?: string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_plan_version_id_fkey"
      columns: ["plan_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_scheduled_plan_version_id_fkey"
      columns: ["scheduled_plan_version_id"]
isOneToOne: false
      referencedRelation: "plan_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"support_access_grants": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"reason": string,"revoked_at": string | null,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"reason": string,"revoked_at"?: string | null,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"reason"?: string,"revoked_at"?: string | null,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_access_grants_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_access_grants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"support_files": {
                  Row: {
                    "bytes": number,"created_at": string,"id": string,"message_id": string,"mime": string,"name": string,"storage_path": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": number,"created_at"?: string,"id": string,"message_id": string,"mime": string,"name": string,"storage_path"?: never,"tenant_id": string
                  }
                  Update: {
                    "bytes"?: number,"created_at"?: string,"id"?: string,"message_id"?: string,"mime"?: string,"name"?: string,"storage_path"?: never,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_files_tenant_id_message_id_fkey"
      columns: ["tenant_id","message_id"]
isOneToOne: false
      referencedRelation: "support_messages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"support_messages": {
                  Row: {
                    "author_user_id": string | null,"body": string,"created_at": string,"id": string,"kind": string,"meta": NonNullable<Json>,"tenant_id": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind": string,"meta"?: NonNullable<Json>,"tenant_id": string,"ticket_id": string
                  }
                  Update: {
                    "author_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"meta"?: NonNullable<Json>,"tenant_id"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_messages_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_messages_tenant_id_ticket_id_fkey"
      columns: ["tenant_id","ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "assigned_to": string | null,"category": string,"created_at": string,"created_by": string | null,"first_replied_at": string | null,"has_priority": boolean,"id": string,"last_message_at": string,"late_replies": number,"number": number,"overdue_told_at": string | null,"priority": string,"rating": string | null,"rating_note": string,"replies": number,"reply_due_at": string | null,"solved_at": string | null,"status": string,"subject": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"category": string,"created_at"?: string,"created_by"?: string | null,"first_replied_at"?: string | null,"has_priority"?: boolean,"id"?: string,"last_message_at"?: string,"late_replies"?: number,"number"?: never,"overdue_told_at"?: string | null,"priority": string,"rating"?: string | null,"rating_note"?: string,"replies"?: number,"reply_due_at"?: string | null,"solved_at"?: string | null,"status"?: string,"subject": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"category"?: string,"created_at"?: string,"created_by"?: string | null,"first_replied_at"?: string | null,"has_priority"?: boolean,"id"?: string,"last_message_at"?: string,"late_replies"?: number,"number"?: never,"overdue_told_at"?: string | null,"priority"?: string,"rating"?: string | null,"rating_note"?: string,"replies"?: number,"reply_due_at"?: string | null,"solved_at"?: string | null,"status"?: string,"subject"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"task_activities": {
                  Row: {
                    "actor_user_id": string | null,"body": string,"created_at": string,"id": number,"kind": string,"meta": NonNullable<Json>,"task_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: never,"kind": string,"meta"?: NonNullable<Json>,"task_id": string,"tenant_id": string
                  }
                  Update: {
                    "actor_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: never,"kind"?: string,"meta"?: NonNullable<Json>,"task_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_activities_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_activities_tenant_id_task_id_fkey"
      columns: ["tenant_id","task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"task_files": {
                  Row: {
                    "added_by": string | null,"bytes": number,"created_at": string,"id": string,"mime": string,"name": string,"storage_path": string | null,"task_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"bytes": number,"created_at"?: string,"id": string,"mime": string,"name": string,"storage_path"?: never,"task_id": string,"tenant_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"bytes"?: number,"created_at"?: string,"id"?: string,"mime"?: string,"name"?: string,"storage_path"?: never,"task_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_files_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_files_tenant_id_task_id_fkey"
      columns: ["tenant_id","task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"task_steps": {
                  Row: {
                    "created_at": string,"done": boolean,"id": string,"task_id": string,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"task_id": string,"tenant_id": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"task_id"?: string,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_steps_tenant_id_task_id_fkey"
      columns: ["tenant_id","task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "assigned_to": string | null,"brand_id": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"details": string,"due_day": string | null,"id": string,"lead_id": string | null,"made_by": string,"priority": string,"reminded_at": string | null,"repeats": string,"status": string,"tenant_id": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"brand_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"details"?: string,"due_day"?: string | null,"id"?: string,"lead_id"?: string | null,"made_by"?: string,"priority"?: string,"reminded_at"?: string | null,"repeats"?: string,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "assigned_to"?: string | null,"brand_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"details"?: string,"due_day"?: string | null,"id"?: string,"lead_id"?: string | null,"made_by"?: string,"priority"?: string,"reminded_at"?: string | null,"repeats"?: string,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tasks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tenant_ai_settings": {
                  Row: {
                    "allow_external": boolean,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_external"?: boolean,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "allow_external"?: boolean,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_ai_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_ai_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_looks": {
                  Row: {
                    "colour": string,"created_at": string,"is_on": boolean,"logo_path": string | null,"name": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "colour": string,"created_at"?: string,"is_on"?: boolean,"logo_path"?: string | null,"name": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "colour"?: string,"created_at"?: string,"is_on"?: boolean,"logo_path"?: string | null,"name"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_looks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_looks_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_memberships": {
                  Row: {
                    "all_brands": boolean,"created_at": string,"id": string,"is_owner": boolean,"role_id": string | null,"status": string,"tenant_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_brands"?: boolean,"created_at"?: string,"id"?: string,"is_owner"?: boolean,"role_id"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "all_brands"?: boolean,"created_at"?: string,"id"?: string,"is_owner"?: boolean,"role_id"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_memberships_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_memberships_tenant_id_role_id_fkey"
      columns: ["tenant_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tenant_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_provisioning_jobs": {
                  Row: {
                    "attempts": number,"completed_at": string | null,"created_at": string,"id": string,"last_error": string | null,"next_attempt_at": string,"order_id": string,"status": string,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"order_id": string,"status"?: string,"tenant_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"order_id"?: string,"status"?: string,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_provisioning_jobs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_provisioning_jobs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "business_category": string | null,"business_profile": NonNullable<Json>,"city": string | null,"country": string,"created_at": string,"created_by": string | null,"gstin": string | null,"id": string,"name": string,"onboarding_completed_at": string | null,"require_second_step": boolean,"slug": string,"source": string,"state": string | null,"status": string,"status_reason": string | null,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_category"?: string | null,"business_profile"?: NonNullable<Json>,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"gstin"?: string | null,"id"?: string,"name": string,"onboarding_completed_at"?: string | null,"require_second_step"?: boolean,"slug": string,"source"?: string,"state"?: string | null,"status"?: string,"status_reason"?: string | null,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "business_category"?: string | null,"business_profile"?: NonNullable<Json>,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"gstin"?: string | null,"id"?: string,"name"?: string,"onboarding_completed_at"?: string | null,"require_second_step"?: boolean,"slug"?: string,"source"?: string,"state"?: string | null,"status"?: string,"status_reason"?: string | null,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenants_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"usage_counters": {
                  Row: {
                    "consumed": number,"feature_key": string,"period_start": string,"reserved": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consumed"?: number,"feature_key": string,"period_start": string,"reserved"?: number,"tenant_id": string
                  }
                  Update: {
                    "consumed"?: number,"feature_key"?: string,"period_start"?: string,"reserved"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_counters_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "usage_counters_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"usage_ledger": {
                  Row: {
                    "amount": number,"created_at": string,"event": string,"feature_key": string,"id": number,"metadata": NonNullable<Json>,"period_start": string,"reservation_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"event": string,"feature_key": string,"id"?: never,"metadata"?: NonNullable<Json>,"period_start": string,"reservation_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"event"?: string,"feature_key"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"period_start"?: string,"reservation_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"usage_reservations": {
                  Row: {
                    "amount": number,"consumed_amount": number | null,"created_at": string,"expires_at": string,"feature_key": string,"id": string,"idempotency_key": string,"period_start": string,"settled_at": string | null,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"consumed_amount"?: number | null,"created_at"?: string,"expires_at": string,"feature_key": string,"id"?: string,"idempotency_key": string,"period_start": string,"settled_at"?: string | null,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "amount"?: number,"consumed_amount"?: number | null,"created_at"?: string,"expires_at"?: string,"feature_key"?: string,"id"?: string,"idempotency_key"?: string,"period_start"?: string,"settled_at"?: string | null,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_reservations_feature_key_fkey"
      columns: ["feature_key"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "usage_reservations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"video_renders": {
                  Row: {
                    "brand_id": string,"bytes": number,"created_at": string,"created_by": string | null,"document": NonNullable<Json>,"failure": string | null,"file_gone": boolean,"finished_at": string | null,"hash": string | null,"id": string,"notes": (string)[],"revision": string,"seconds": number,"shape": string,"status": string,"storage_path": string,"tenant_id": string,"video_id": string,"video_reservation_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"bytes"?: number,"created_at"?: string,"created_by"?: string | null,"document": NonNullable<Json>,"failure"?: string | null,"file_gone"?: boolean,"finished_at"?: string | null,"hash"?: string | null,"id"?: string,"notes"?: (string)[],"revision": string,"seconds": number,"shape": string,"status"?: string,"storage_path"?: never,"tenant_id": string,"video_id": string,"video_reservation_id"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"bytes"?: number,"created_at"?: string,"created_by"?: string | null,"document"?: NonNullable<Json>,"failure"?: string | null,"file_gone"?: boolean,"finished_at"?: string | null,"hash"?: string | null,"id"?: string,"notes"?: (string)[],"revision"?: string,"seconds"?: number,"shape"?: string,"status"?: string,"storage_path"?: never,"tenant_id"?: string,"video_id"?: string,"video_reservation_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_renders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_renders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_renders_tenant_id_video_id_fkey"
      columns: ["tenant_id","video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "video_renders_video_reservation_id_fkey"
      columns: ["video_reservation_id"]
isOneToOne: false
      referencedRelation: "usage_reservations"
      referencedColumns: ["id"]
    }
                  ]
                },"videos": {
                  Row: {
                    "approved_render_id": string | null,"asset_ids": (string)[],"brand_id": string,"brief": NonNullable<Json>,"counted": boolean,"created_at": string,"created_by": string | null,"document": NonNullable<Json>,"failure": string | null,"id": string,"idempotency_key": string,"made_with": string,"name": string,"revision": string,"shape": string,"status": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_render_id"?: string | null,"asset_ids"?: (string)[],"brand_id": string,"brief"?: NonNullable<Json>,"counted"?: boolean,"created_at"?: string,"created_by"?: string | null,"document": NonNullable<Json>,"failure"?: string | null,"id"?: string,"idempotency_key": string,"made_with"?: string,"name": string,"revision"?: string,"shape": string,"status"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_render_id"?: string | null,"asset_ids"?: (string)[],"brand_id"?: string,"brief"?: NonNullable<Json>,"counted"?: boolean,"created_at"?: string,"created_by"?: string | null,"document"?: NonNullable<Json>,"failure"?: string | null,"id"?: string,"idempotency_key"?: string,"made_with"?: string,"name"?: string,"revision"?: string,"shape"?: string,"status"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "videos_approved_render_fkey"
      columns: ["approved_render_id"]
isOneToOne: false
      referencedRelation: "video_renders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "videos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "videos_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "videos_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"voice_assistants": {
                  Row: {
                    "brand_id": string,"closing": string,"created_at": string,"days": (number)[],"from_hour": number,"greeting": string,"id": string,"language": string,"max_minutes": number,"questions": (string)[],"status": string,"tenant_id": string,"to_hour": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"closing": string,"created_at"?: string,"days"?: (number)[],"from_hour"?: number,"greeting": string,"id"?: string,"language"?: string,"max_minutes"?: number,"questions"?: (string)[],"status"?: string,"tenant_id": string,"to_hour"?: number,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"closing"?: string,"created_at"?: string,"days"?: (number)[],"from_hour"?: number,"greeting"?: string,"id"?: string,"language"?: string,"max_minutes"?: number,"questions"?: (string)[],"status"?: string,"tenant_id"?: string,"to_hour"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_assistants_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: true
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "voice_assistants_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"voice_blocks": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"note": string,"phone": string,"phone_key": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string,"phone": string,"phone_key": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string,"phone"?: string,"phone_key"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_blocks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_blocks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"voice_calls": {
                  Row: {
                    "answers": NonNullable<Json>,"assistant_id": string,"blocked_by": (string)[],"brand_id": string,"charged": boolean,"closing": string,"created_at": string,"created_by": string | null,"direction": string,"ended_at": string | null,"id": string,"kind": string,"language": string,"last_line": number | null,"lead_id": string | null,"max_minutes": number,"outcome": string | null,"questions": (string)[],"seconds": number,"status": string,"step": number,"tenant_id": string,"to_follow_up": (string)[],"waiting": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"assistant_id": string,"blocked_by"?: (string)[],"brand_id": string,"charged"?: boolean,"closing": string,"created_at"?: string,"created_by"?: string | null,"direction": string,"ended_at"?: string | null,"id"?: string,"kind"?: string,"language": string,"last_line"?: number | null,"lead_id"?: string | null,"max_minutes": number,"outcome"?: string | null,"questions": (string)[],"seconds"?: number,"status"?: string,"step"?: number,"tenant_id": string,"to_follow_up"?: (string)[],"waiting"?: boolean
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"assistant_id"?: string,"blocked_by"?: (string)[],"brand_id"?: string,"charged"?: boolean,"closing"?: string,"created_at"?: string,"created_by"?: string | null,"direction"?: string,"ended_at"?: string | null,"id"?: string,"kind"?: string,"language"?: string,"last_line"?: number | null,"lead_id"?: string | null,"max_minutes"?: number,"outcome"?: string | null,"questions"?: (string)[],"seconds"?: number,"status"?: string,"step"?: number,"tenant_id"?: string,"to_follow_up"?: (string)[],"waiting"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_calls_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_calls_tenant_id_assistant_id_fkey"
      columns: ["tenant_id","assistant_id"]
isOneToOne: false
      referencedRelation: "voice_assistants"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "voice_calls_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "voice_calls_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_calls_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"voice_lines": {
                  Row: {
                    "body": string,"call_id": string,"created_at": string,"fact_ids": (string)[],"id": number,"tenant_id": string,"who": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"call_id": string,"created_at"?: string,"fact_ids"?: (string)[],"id"?: never,"tenant_id": string,"who": string
                  }
                  Update: {
                    "body"?: string,"call_id"?: string,"created_at"?: string,"fact_ids"?: (string)[],"id"?: never,"tenant_id"?: string,"who"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_lines_tenant_id_call_id_fkey"
      columns: ["tenant_id","call_id"]
isOneToOne: false
      referencedRelation: "voice_calls"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"voice_stops": {
                  Row: {
                    "created_at": string,"stopped_by": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"stopped_by"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"stopped_by"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_stops_stopped_by_fkey"
      columns: ["stopped_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_stops_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_deliveries": {
                  Row: {
                    "attempts": number,"automation_id": string | null,"code": number | null,"created_at": string,"error": string | null,"id": string,"lead_id": string | null,"send_after": string,"sent_at": string | null,"status": string,"tenant_id": string,"webhook_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"automation_id"?: string | null,"code"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"lead_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"webhook_id": string
                  }
                  Update: {
                    "attempts"?: number,"automation_id"?: string | null,"code"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"lead_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"webhook_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_deliveries_automation_id_fkey"
      columns: ["automation_id"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "webhook_deliveries_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "webhook_deliveries_tenant_id_webhook_id_fkey"
      columns: ["tenant_id","webhook_id"]
isOneToOne: false
      referencedRelation: "webhooks"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"webhooks": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"secret": string,"tenant_id": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"secret"?: string,"tenant_id": string,"url": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"secret"?: string,"tenant_id"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhooks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "webhooks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"website_leads": {
                  Row: {
                    "company": string | null,"created_at": string,"email": string,"id": string,"kind": string,"message": string,"name": string,"phone": string | null,"preferred_time": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company"?: string | null,"created_at"?: string,"email": string,"id"?: string,"kind": string,"message"?: string,"name": string,"phone"?: string | null,"preferred_time"?: string | null,"status"?: string
                  }
                  Update: {
                    "company"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"kind"?: string,"message"?: string,"name"?: string,"phone"?: string | null,"preferred_time"?: string | null,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"whatsapp_chats": {
                  Row: {
                    "assigned_to": string | null,"brand_id": string,"contact_id": string | null,"created_at": string,"draft": string,"draft_facts": (string)[],"id": string,"introduced_at": string | null,"last_at": string,"last_in_at": string | null,"last_in_id": number | null,"last_out_at": string | null,"last_text": string,"lead_id": string | null,"mode": string | null,"name": string,"needs_person": boolean,"number_id": string,"opted_out_at": string | null,"phone": string | null,"reason": string,"status": string,"tags": (string)[],"tenant_id": string,"updated_at": string,"waiting": boolean,"window_start": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"brand_id": string,"contact_id"?: string | null,"created_at"?: string,"draft"?: string,"draft_facts"?: (string)[],"id"?: string,"introduced_at"?: string | null,"last_at"?: string,"last_in_at"?: string | null,"last_in_id"?: number | null,"last_out_at"?: string | null,"last_text"?: string,"lead_id"?: string | null,"mode"?: string | null,"name"?: string,"needs_person"?: boolean,"number_id": string,"opted_out_at"?: string | null,"phone"?: string | null,"reason"?: string,"status"?: string,"tags"?: (string)[],"tenant_id": string,"updated_at"?: string,"waiting"?: boolean,"window_start"?: string | null
                  }
                  Update: {
                    "assigned_to"?: string | null,"brand_id"?: string,"contact_id"?: string | null,"created_at"?: string,"draft"?: string,"draft_facts"?: (string)[],"id"?: string,"introduced_at"?: string | null,"last_at"?: string,"last_in_at"?: string | null,"last_in_id"?: number | null,"last_out_at"?: string | null,"last_text"?: string,"lead_id"?: string | null,"mode"?: string | null,"name"?: string,"needs_person"?: boolean,"number_id"?: string,"opted_out_at"?: string | null,"phone"?: string | null,"reason"?: string,"status"?: string,"tags"?: (string)[],"tenant_id"?: string,"updated_at"?: string,"waiting"?: boolean,"window_start"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_chats_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "whatsapp_chats_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "whatsapp_chats_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "whatsapp_chats_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "whatsapp_chats_tenant_id_number_id_fkey"
      columns: ["tenant_id","number_id"]
isOneToOne: false
      referencedRelation: "whatsapp_numbers"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"whatsapp_messages": {
                  Row: {
                    "attempts": number,"author": string,"body": string,"chat_id": string,"client_key": string | null,"created_at": string,"error": string | null,"fact_ids": (string)[],"id": number,"kind": string,"provider_id": string | null,"send_after": string,"sent_at": string | null,"status": string,"template": Json | null,"tenant_id": string,"user_id": string | null,"with_ai": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"author": string,"body"?: string,"chat_id": string,"client_key"?: string | null,"created_at"?: string,"error"?: string | null,"fact_ids"?: (string)[],"id"?: never,"kind"?: string,"provider_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status": string,"template"?: Json | null,"tenant_id": string,"user_id"?: string | null,"with_ai"?: boolean
                  }
                  Update: {
                    "attempts"?: number,"author"?: string,"body"?: string,"chat_id"?: string,"client_key"?: string | null,"created_at"?: string,"error"?: string | null,"fact_ids"?: (string)[],"id"?: never,"kind"?: string,"provider_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"template"?: Json | null,"tenant_id"?: string,"user_id"?: string | null,"with_ai"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_messages_tenant_id_chat_id_fkey"
      columns: ["tenant_id","chat_id"]
isOneToOne: false
      referencedRelation: "whatsapp_chats"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "whatsapp_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_numbers": {
                  Row: {
                    "brand_id": string,"created_at": string,"handover": string,"id": string,"intro": string,"kind": string,"make_leads": boolean,"mode": string,"name": string,"phone": string,"phone_number_id": string | null,"status": string,"tenant_id": string,"updated_at": string,"waba_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"handover"?: string,"id"?: string,"intro"?: string,"kind": string,"make_leads"?: boolean,"mode"?: string,"name": string,"phone"?: string,"phone_number_id"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string,"waba_id"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"handover"?: string,"id"?: string,"intro"?: string,"kind"?: string,"make_leads"?: boolean,"mode"?: string,"name"?: string,"phone"?: string,"phone_number_id"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"waba_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_numbers_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "whatsapp_numbers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_quick_replies": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"tenant_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"tenant_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_quick_replies_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_templates": {
                  Row: {
                    "attempts": number,"body": string,"brand_id": string,"category": string,"check_after": string | null,"created_at": string,"created_by": string | null,"decided_at": string | null,"footer": string,"id": string,"language": string,"name": string,"number_id": string,"provider_id": string | null,"reason": string,"samples": (string)[],"status": string,"tenant_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body": string,"brand_id": string,"category": string,"check_after"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"footer"?: string,"id"?: string,"language": string,"name": string,"number_id": string,"provider_id"?: string | null,"reason"?: string,"samples"?: (string)[],"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"body"?: string,"brand_id"?: string,"category"?: string,"check_after"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"footer"?: string,"id"?: string,"language"?: string,"name"?: string,"number_id"?: string,"provider_id"?: string | null,"reason"?: string,"samples"?: (string)[],"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "whatsapp_templates_tenant_id_brand_id_fkey"
      columns: ["tenant_id","brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "whatsapp_templates_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "whatsapp_templates_tenant_id_number_id_fkey"
      columns: ["tenant_id","number_id"]
isOneToOne: false
      referencedRelation: "whatsapp_numbers"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"ad_advice":
{ Args: { "p_plan": string }; Returns: Json
                           },
"add_chat_note":
{ Args: { "p_body": string,"p_chat": string }; Returns: undefined
                           },
"add_days_off":
{ Args: { "p_from": string,"p_reason": string,"p_tenant": string,"p_to": string,"p_user": string }; Returns: number
                           },
"add_email_contacts":
{ Args: { "p_agreed": boolean,"p_brand": string,"p_group": string,"p_note": string,"p_rows": Json,"p_source": string,"p_tenant": string }; Returns: Json
                           },
"add_leads_to_emails":
{ Args: { "p_brand": string,"p_group": string,"p_tenant": string }; Returns: number
                           },
"add_page_domain":
{ Args: { "p_brand": string,"p_home": string,"p_host": string,"p_tenant": string }; Returns: string
                           },
"add_site":
{ Args: { "p_brand": string,"p_confirmed": boolean,"p_tenant": string,"p_url": string }; Returns: string
                           },
"add_support_file":
{ Args: { "p_bytes": number,"p_id": string,"p_message": string,"p_mime": string,"p_name": string }; Returns: undefined
                           },
"add_task_file":
{ Args: { "p_bytes": number,"p_id": string,"p_mime": string,"p_name": string,"p_task": string }; Returns: undefined
                           },
"add_task_steps":
{ Args: { "p_task": string,"p_titles": (string)[] }; Returns: undefined
                           },
"admin_add_site_file":
{ Args: { "p_bytes": number,"p_height": number,"p_id": string,"p_name": string,"p_width": number }; Returns: undefined
                           },
"admin_agents":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_ai_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_assign_subscription":
{ Args: { "p_amount": number,"p_ends_at": string,"p_interval": string,"p_mode": string,"p_note": string,"p_plan_version": string,"p_tenant": string }; Returns: undefined
                           },
"admin_clear_override":
{ Args: { "p_feature": string,"p_tenant": string }; Returns: undefined
                           },
"admin_connect_page":
{ Args: { "p_brand": string,"p_instagram_id": string,"p_name": string,"p_page_id": string,"p_tenant": string }; Returns: undefined
                           },
"admin_connect_whatsapp":
{ Args: { "p_brand": string,"p_name": string,"p_phone": string,"p_phone_number_id": string,"p_tenant": string,"p_waba_id": string }; Returns: string
                           },
"admin_create_company":
{ Args: { "p_amount": number,"p_company": Json,"p_ends_at": string,"p_interval": string,"p_mode": string,"p_note"?: string,"p_owner_email": string,"p_plan_version": string }; Returns: string
                           },
"admin_dashboard":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_delete_article":
{ Args: { "p_article": string }; Returns: undefined
                           },
"admin_delete_guidance":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_playbook":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_redirect":
{ Args: { "p_from": string }; Returns: undefined
                           },
"admin_end_support_access":
{ Args: { "p_tenant": string }; Returns: undefined
                           },
"admin_fix_site_error":
{ Args: { "p_fingerprint": string }; Returns: undefined
                           },
"admin_grant_support_access":
{ Args: { "p_minutes"?: number,"p_reason": string,"p_tenant": string }; Returns: string
                           },
"admin_help_gaps":
{ Args: Record<PropertyKey, never>; Returns: {
              "asked_at": string,"question": string,"status": string
            }[]
                           },
"admin_page_domain":
{ Args: { "p_do": string,"p_domain": string,"p_note": string }; Returns: undefined
                           },
"admin_page_domains":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_publish_site_doc":
{ Args: { "p_doc": string,"p_version": number }; Returns: undefined
                           },
"admin_reply_ticket":
{ Args: { "p_body": string,"p_then": string,"p_ticket": string }; Returns: string
                           },
"admin_request_refund":
{ Args: { "p_amount": number,"p_payment": string,"p_reason": string,"p_refund": string }; Returns: string
                           },
"admin_restore_site_doc":
{ Args: { "p_doc": string,"p_from": number,"p_version": number }; Returns: undefined
                           },
"admin_retry_provisioning":
{ Args: { "p_order": string }; Returns: Json
                           },
"admin_save_ai_provider":
{ Args: { "p_daily_budget_micros": number,"p_enabled": boolean,"p_input_price_micros": number,"p_key": string,"p_model": string,"p_output_price_micros": number,"p_priority": number }; Returns: undefined
                           },
"admin_save_article":
{ Args: { "p_article": string,"p_body": string,"p_published": boolean,"p_section": string,"p_slug": string,"p_sort": number,"p_summary": string,"p_title": string,"p_version": number }; Returns: string
                           },
"admin_save_guidance":
{ Args: { "p_body": string,"p_category": string,"p_id": string,"p_published": boolean,"p_sort": number,"p_title": string,"p_version": number }; Returns: string
                           },
"admin_save_plan":
{ Args: { "p_entitlements": Json,"p_meta": Json,"p_plan": string,"p_prices": Json }; Returns: string
                           },
"admin_save_playbook":
{ Args: { "p_data": Json,"p_id": string,"p_version": number }; Returns: string
                           },
"admin_save_redirect":
{ Args: { "p_from": string,"p_to": string }; Returns: undefined
                           },
"admin_save_setting":
{ Args: { "p_key": string,"p_value": Json }; Returns: undefined
                           },
"admin_save_site_doc":
{ Args: { "p_content": Json,"p_doc": string,"p_kind": string,"p_slug": string,"p_version": number }; Returns: string
                           },
"admin_set_agent":
{ Args: { "p_enabled": boolean,"p_key": string }; Returns: undefined
                           },
"admin_set_company_status":
{ Args: { "p_reason": string,"p_status": string,"p_tenant": string }; Returns: undefined
                           },
"admin_set_override":
{ Args: { "p_enabled": boolean,"p_expires_at": string,"p_feature": string,"p_limit": number,"p_reason": string,"p_tenant": string,"p_unlimited": boolean }; Returns: undefined
                           },
"admin_set_release_status":
{ Args: { "p_feature": string,"p_status": string }; Returns: undefined
                           },
"admin_site_errors":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_support_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_support_team":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"name": string
            }[]
                           },
"admin_system":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_template_use":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_unpublish_site_doc":
{ Args: { "p_archive": boolean,"p_doc": string,"p_version": number }; Returns: undefined
                           },
"admin_update_ticket":
{ Args: { "p_assigned_to": string,"p_category": string,"p_priority": string,"p_status": string,"p_ticket": string }; Returns: undefined
                           },
"ai_worker_heartbeat":
{ Args: { "p_configured": (string)[],"p_worker": string }; Returns: undefined
                           },
"approve_post_plan":
{ Args: { "p_plan": string,"p_version": number }; Returns: Json
                           },
"archive_ad_plan":
{ Args: { "p_plan": string }; Returns: undefined
                           },
"archive_design":
{ Args: { "p_design": string }; Returns: undefined
                           },
"archive_post":
{ Args: { "p_post": string }; Returns: undefined
                           },
"archive_video":
{ Args: { "p_video": string }; Returns: undefined
                           },
"ask_help":
{ Args: { "p_follows": string,"p_question": string,"p_tenant": string }; Returns: string
                           },
"assign_chat":
{ Args: { "p_chat": string,"p_user": string }; Returns: undefined
                           },
"assign_lead":
{ Args: { "p_lead": string,"p_user": string }; Returns: undefined
                           },
"attach_autopay_order":
{ Args: { "p_customer": string,"p_mandate": string,"p_order": string }; Returns: string
                           },
"attach_provider_order":
{ Args: { "p_order": string,"p_provider_order_id": string }; Returns: string
                           },
"authorize_action":
{ Args: { "p_brand"?: string,"p_permission": string,"p_tenant": string }; Returns: Json
                           },
"autopay_announced":
{ Args: { "p_after": string,"p_charge": string,"p_provider_order_id": string }; Returns: undefined
                           },
"autopay_offer":
{ Args: { "p_tenant": string }; Returns: Json
                           },
"autopay_refused":
{ Args: { "p_charge": string,"p_reason": string }; Returns: undefined
                           },
"autopay_tidied":
{ Args: { "p_mandate": string,"p_what": string }; Returns: undefined
                           },
"begin_autopay":
{ Args: { "p_phone": string,"p_provider": string,"p_tenant": string,"p_user": string }; Returns: {
              "approval_order_id": string | null,
"approval_payment_id": string | null,
"approval_returned": boolean,
"approved_at": string | null,
"billing": NonNullable<Json>,
"cleared": boolean,
"created_at": string,
"currency": string,
"customer_ref": string | null,
"id": string,
"label": string | null,
"limit_minor": number,
"phone": string,
"provider": string,
"status": string,
"stop_reason": string | null,
"stopped_at": string | null,
"tenant_id": string,
"token_ref": string | null,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "autopay_mandates"
        isOneToOne: true
        isSetofReturn: false
      } },
"block_number":
{ Args: { "p_note": string,"p_phone": string,"p_tenant": string }; Returns: undefined
                           },
"book_appointment":
{ Args: { "p_consent": string,"p_lead": Json,"p_note": string,"p_start": string,"p_token": string,"p_utm": Json }; Returns: string
                           },
"cancel_ad_writing":
{ Args: { "p_plan": string }; Returns: undefined
                           },
"cancel_addon":
{ Args: { "p_subscription_addon": string }; Returns: undefined
                           },
"cancel_appointment":
{ Args: { "p_reason": string,"p_visit": string }; Returns: undefined
                           },
"cancel_command":
{ Args: { "p_command": string }; Returns: undefined
                           },
"cancel_post":
{ Args: { "p_post": string }; Returns: undefined
                           },
"cancel_post_plan":
{ Args: { "p_plan": string }; Returns: undefined
                           },
"cancel_poster":
{ Args: { "p_design": string }; Returns: undefined
                           },
"cancel_site_check":
{ Args: { "p_check": string }; Returns: undefined
                           },
"cancel_video_work":
{ Args: { "p_video": string }; Returns: undefined
                           },
"change_email_contact":
{ Args: { "p_action": string,"p_contact": string,"p_group": string }; Returns: undefined
                           },
"change_visit":
{ Args: { "p_reason": string,"p_start": string,"p_visit": string }; Returns: undefined
                           },
"check_page_domain":
{ Args: { "p_domain": string }; Returns: Json
                           },
"check_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"choose_design_version":
{ Args: { "p_design": string,"p_version": string }; Returns: undefined
                           },
"claim_ai_job":
{ Args: { "p_lease_seconds": number,"p_worker": string }; Returns: Json
                           },
"claim_autopay":
{ Args: { "p_charge": string }; Returns: boolean
                           },
"claim_email_message":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_meta_lead":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_pushes":
{ Args: { "p_limit": number }; Returns: Json
                           },
"claim_social_post":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_webhook":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_whatsapp_message":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_whatsapp_template":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"clear_scheduled_change":
{ Args: { "p_tenant": string }; Returns: undefined
                           },
"close_chat":
{ Args: { "p_chat": string,"p_closed": boolean }; Returns: undefined
                           },
"comment_on_task":
{ Args: { "p_body": string,"p_mentions"?: (string)[],"p_task": string }; Returns: undefined
                           },
"complete_ads_job":
{ Args: { "p_content": Json,"p_job": string,"p_made_with": string,"p_token": string }; Returns: boolean
                           },
"complete_call_turn":
{ Args: { "p_answered": boolean,"p_asked": boolean,"p_facts": (string)[],"p_job": string,"p_made_with": string,"p_reply": string,"p_token": string,"p_wants": string }; Returns: boolean
                           },
"complete_chat_job":
{ Args: { "p_action": string,"p_facts": (string)[],"p_job": string,"p_made_with": string,"p_text": string,"p_token": string }; Returns: boolean
                           },
"complete_command_job":
{ Args: { "p_elsewhere": (string)[],"p_job": string,"p_made_with": string,"p_reply": string,"p_steps": Json,"p_token": string }; Returns: boolean
                           },
"complete_document":
{ Args: { "p_job": string,"p_notes": (string)[],"p_parts": Json,"p_token": string }; Returns: boolean
                           },
"complete_email_job":
{ Args: { "p_email": Json,"p_job": string,"p_made_with": string,"p_token": string }; Returns: boolean
                           },
"complete_free_order":
{ Args: { "p_order": string }; Returns: undefined
                           },
"complete_help_answer":
{ Args: { "p_answer": string,"p_articles": (string)[],"p_job": string,"p_made_with": string,"p_token": string }; Returns: boolean
                           },
"complete_post_job":
{ Args: { "p_captions": Json,"p_job": string,"p_made_with": string,"p_token": string }; Returns: boolean
                           },
"complete_post_plan_job":
{ Args: { "p_job": string,"p_made_with": string,"p_posts": Json,"p_token": string }; Returns: boolean
                           },
"complete_poster_job":
{ Args: { "p_job": string,"p_token": string,"p_versions": Json }; Returns: boolean
                           },
"complete_site_check":
{ Args: { "p_job": string,"p_result": Json,"p_token": string }; Returns: boolean
                           },
"complete_video_render":
{ Args: { "p_bytes": number,"p_hash": string,"p_job": string,"p_notes": (string)[],"p_seconds": number,"p_token": string }; Returns: boolean
                           },
"complete_video_script":
{ Args: { "p_document": Json,"p_job": string,"p_made_with": string,"p_token": string }; Returns: boolean
                           },
"confirm_fact":
{ Args: { "p_fact": string }; Returns: undefined
                           },
"consume_usage":
{ Args: { "p_actual"?: number,"p_reservation": string }; Returns: Json
                           },
"control_email":
{ Args: { "p_action": string,"p_email": string }; Returns: undefined
                           },
"copy_whatsapp_template":
{ Args: { "p_template": string }; Returns: string
                           },
"count_landing_event":
{ Args: { "p_kind": string,"p_slug": string,"p_variant"?: string }; Returns: undefined
                           },
"create_appointment":
{ Args: { "p_host": string,"p_lead": string,"p_minutes": number,"p_note": string,"p_place": string,"p_place_kind": string,"p_start": string,"p_tell": boolean,"p_title": string }; Returns: string
                           },
"create_landing_page":
{ Args: { "p_brand": string,"p_content": Json,"p_name": string,"p_slug": string,"p_tenant": string }; Returns: string
                           },
"create_lead":
{ Args: { "p_assign_to": string,"p_brand": string,"p_consent": string,"p_lead": Json,"p_note": string,"p_source": string,"p_tenant": string }; Returns: Json
                           },
"create_order":
{ Args: { "p_addon"?: string,"p_billing"?: Json,"p_company"?: Json,"p_coupon"?: string,"p_currency"?: string,"p_interval"?: string,"p_kind": string,"p_provider": string,"p_quantity"?: number,"p_tenant": string,"p_user": string,"p_version"?: string }; Returns: {
              "addon_id": string | null,
"billing_details": NonNullable<Json>,
"billing_interval": string | null,
"company": NonNullable<Json>,
"coupon_id": string | null,
"created_at": string,
"currency": string,
"discount_minor": number,
"fulfilled_at": string | null,
"id": string,
"kind": string,
"lines": NonNullable<Json>,
"paid_at": string | null,
"plan_amount_minor": number | null,
"plan_version_id": string | null,
"provider": string,
"provider_order_id": string | null,
"quantity": number,
"status": string,
"subtotal_minor": number,
"tax_breakdown": NonNullable<Json>,
"tax_minor": number,
"tenant_id": string | null,
"total_minor": number,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"decide_approval":
{ Args: { "p_approval": string,"p_approve": boolean,"p_note": string }; Returns: undefined
                           },
"delete_ad_results":
{ Args: { "p_entry": string,"p_plan": string }; Returns: undefined
                           },
"delete_ad_spend":
{ Args: { "p_spend": string }; Returns: undefined
                           },
"delete_automation":
{ Args: { "p_automation": string }; Returns: undefined
                           },
"delete_booking_page":
{ Args: { "p_page": string }; Returns: undefined
                           },
"delete_calendar_entry":
{ Args: { "p_entry": string }; Returns: undefined
                           },
"delete_chat":
{ Args: { "p_chat": string }; Returns: undefined
                           },
"delete_days_off":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_fact":
{ Args: { "p_fact": string }; Returns: undefined
                           },
"delete_landing_page":
{ Args: { "p_page": string }; Returns: undefined
                           },
"delete_lead":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"delete_lead_rule":
{ Args: { "p_rule": string }; Returns: undefined
                           },
"delete_lead_source":
{ Args: { "p_source": string }; Returns: undefined
                           },
"delete_media_folder":
{ Args: { "p_folder": string }; Returns: undefined
                           },
"delete_practice_call":
{ Args: { "p_call": string }; Returns: undefined
                           },
"delete_quick_reply":
{ Args: { "p_reply": string,"p_tenant": string }; Returns: undefined
                           },
"delete_report_mail":
{ Args: { "p_mail": string }; Returns: undefined
                           },
"delete_role":
{ Args: { "p_role": string,"p_tenant": string }; Returns: undefined
                           },
"delete_site":
{ Args: { "p_site": string }; Returns: undefined
                           },
"delete_strategy":
{ Args: { "p_strategy": string }; Returns: undefined
                           },
"delete_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"delete_task_file":
{ Args: { "p_file": string }; Returns: string
                           },
"delete_task_step":
{ Args: { "p_step": string }; Returns: undefined
                           },
"delete_webhook":
{ Args: { "p_webhook": string }; Returns: undefined
                           },
"email_feedback":
{ Args: { "p_kind": string,"p_message": string }; Returns: boolean
                           },
"email_groups":
{ Args: { "p_brand": string,"p_tenant": string }; Returns: {
              "name": string,"people": number
            }[]
                           },
"email_picture":
{ Args: { "p_asset": string,"p_email": string }; Returns: string
                           },
"email_recipient":
{ Args: { "p_token": string }; Returns: Json
                           },
"email_sending_ready":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"email_totals":
{ Args: { "p_emails": (string)[],"p_tenant": string }; Returns: {
              "bounced": number,"clicked": number,"email_id": string,"failed": number,"people": number,"sent": number,"skipped": number,"stopped": number,"waiting": number
            }[]
                           },
"end_autopay_token":
{ Args: { "p_provider": string,"p_token": string }; Returns: string
                           },
"end_page_test":
{ Args: { "p_keep": string,"p_test": string }; Returns: undefined
                           },
"export_design":
{ Args: { "p_design": string,"p_file_type": string }; Returns: Json
                           },
"export_leads":
{ Args: { "p_brand": string,"p_tenant": string }; Returns: Json
                           },
"export_marketing_report":
{ Args: { "p_brand": string,"p_from": string,"p_tenant": string,"p_to": string }; Returns: Json
                           },
"export_post_picture":
{ Args: { "p_post": string }; Returns: Json
                           },
"export_video":
{ Args: { "p_video": string,"p_what": string }; Returns: Json
                           },
"fail_ai_job":
{ Args: { "p_error": string,"p_job": string,"p_retry": boolean,"p_token": string }; Returns: string
                           },
"finish_appointment":
{ Args: { "p_came": boolean,"p_note": string,"p_visit": string }; Returns: undefined
                           },
"finish_asset":
{ Args: { "p_asset": string,"p_hash": string }; Returns: boolean
                           },
"finish_email_message":
{ Args: { "p_error": string,"p_message": string,"p_outcome": string }; Returns: undefined
                           },
"finish_meta_lead":
{ Args: { "p_error": string,"p_external": string,"p_lead": Json,"p_message": string,"p_outcome": string,"p_source": string,"p_token": string }; Returns: string
                           },
"finish_push":
{ Args: { "p_error": string,"p_id": number,"p_outcome": string }; Returns: undefined
                           },
"finish_social_post":
{ Args: { "p_delivery": string,"p_error": string,"p_outcome": string,"p_token": string,"p_url": string }; Returns: boolean
                           },
"finish_webhook":
{ Args: { "p_code": number,"p_delivery": string,"p_error": string,"p_retry": boolean }; Returns: undefined
                           },
"finish_whatsapp_message":
{ Args: { "p_error": string,"p_message": number,"p_provider_id": string,"p_retry": boolean }; Returns: undefined
                           },
"finish_whatsapp_template":
{ Args: { "p_category": string,"p_outcome": string,"p_provider_id": string,"p_reason": string,"p_status": string,"p_template": string }; Returns: undefined
                           },
"follow_email_link":
{ Args: { "p_block": number,"p_token": string }; Returns: string
                           },
"forget_document":
{ Args: { "p_asset": string }; Returns: number
                           },
"forget_recovery_codes":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"forget_task_file":
{ Args: { "p_file": string }; Returns: undefined
                           },
"get_ai_status":
{ Args: { "p_tenant": string }; Returns: Json
                           },
"get_booking_page":
{ Args: { "p_from": string,"p_token": string,"p_visit": string }; Returns: Json
                           },
"get_entitlements":
{ Args: { "p_tenant": string }; Returns: {
              "can_consume": boolean,"category": string,"consumed": number,"description": string,"feature_key": string,"has_access": boolean,"is_unlimited": boolean,"limit_type": string,"limit_value": number,"name": string,"period_start": string,"release_status": string,"remaining": number,"requires_feature": string,"reserved": number,"resets_at": string,"sort_order": number,"state": string,"unit": string
            }[]
                           },
"get_help":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_landing_page":
{ Args: { "p_slug": string }; Returns: Json
                           },
"get_lead_form":
{ Args: { "p_token": string }; Returns: Json
                           },
"get_page_at":
{ Args: { "p_host": string,"p_path": string }; Returns: string
                           },
"get_public_catalog":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_site":
{ Args: { "p_draft": boolean }; Returns: Json
                           },
"get_site_doc":
{ Args: { "p_draft": boolean,"p_kind": string,"p_slug": string }; Returns: Json
                           },
"get_visit":
{ Args: { "p_visit": string }; Returns: Json
                           },
"hang_up":
{ Args: { "p_call": string }; Returns: undefined
                           },
"hide_site_issue":
{ Args: { "p_code": string,"p_hidden": boolean,"p_site": string }; Returns: undefined
                           },
"import_leads":
{ Args: { "p_brand": string,"p_consent": string,"p_rows": Json,"p_share_out": boolean,"p_source": string,"p_tenant": string }; Returns: Json
                           },
"invite_member":
{ Args: { "p_brand_ids"?: (string)[],"p_email": string,"p_role": string,"p_tenant": string }; Returns: string
                           },
"keep_document_parts":
{ Args: { "p_asset": string,"p_parts": (number)[] }; Returns: number
                           },
"landing_page_asset":
{ Args: { "p_asset": string,"p_slug": string }; Returns: string
                           },
"lead_report":
{ Args: { "p_brand": string,"p_from": string,"p_tenant": string }; Returns: Json
                           },
"link_help_ticket":
{ Args: { "p_question": string,"p_ticket": string }; Returns: undefined
                           },
"log_lead_activity":
{ Args: { "p_body": string,"p_done": boolean,"p_kind": string,"p_lead": string }; Returns: undefined
                           },
"mail_name":
{ Args: { "p_slug": string }; Returns: string
                           },
"make_chat_lead":
{ Args: { "p_chat": string }; Returns: string
                           },
"make_poster_size":
{ Args: { "p_design": string,"p_document": Json,"p_format": string,"p_name": string,"p_version": string }; Returns: string
                           },
"make_recovery_codes":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"make_site_task":
{ Args: { "p_code": string,"p_details": string,"p_site": string,"p_title": string }; Returns: string
                           },
"make_video":
{ Args: { "p_revision": string,"p_video": string }; Returns: string
                           },
"mark_notifications_read":
{ Args: { "p_notification": number,"p_tenant": string }; Returns: undefined
                           },
"marketing_report":
{ Args: { "p_brand": string,"p_from": string,"p_tenant": string,"p_to": string }; Returns: Json
                           },
"meta_lead_news":
{ Args: { "p_lead": string,"p_page": string }; Returns: boolean
                           },
"move_appointment":
{ Args: { "p_host": string,"p_minutes": number,"p_start": string,"p_visit": string }; Returns: undefined
                           },
"move_lead":
{ Args: { "p_lead": string,"p_reason": string,"p_stage": string }; Returns: undefined
                           },
"move_lead_rule":
{ Args: { "p_rule": string,"p_up": boolean }; Returns: undefined
                           },
"new_lead_source_key":
{ Args: { "p_source": string }; Returns: string
                           },
"note_post_container":
{ Args: { "p_container": string,"p_delivery": string,"p_token": string }; Returns: boolean
                           },
"open_ticket":
{ Args: { "p_body": string,"p_category": string,"p_priority": string,"p_subject": string,"p_tenant": string }; Returns: Json
                           },
"page_domain_checked":
{ Args: { "p_domain": string,"p_found": boolean }; Returns: string
                           },
"page_domain_hosted":
{ Args: { "p_domain": string,"p_done": boolean }; Returns: undefined
                           },
"page_report_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"preview_invitation":
{ Args: { "p_token": string }; Returns: Json
                           },
"publish_landing_page":
{ Args: { "p_page": string,"p_testimonials_real": boolean,"p_version": number }; Returns: undefined
                           },
"quote_order":
{ Args: { "p_addon"?: string,"p_country"?: string,"p_coupon"?: string,"p_currency"?: string,"p_interval"?: string,"p_kind": string,"p_quantity"?: number,"p_state"?: string,"p_tenant": string,"p_user": string,"p_version"?: string }; Returns: Json
                           },
"rate_help":
{ Args: { "p_helpful": boolean,"p_question": string }; Returns: undefined
                           },
"rate_ticket":
{ Args: { "p_note": string,"p_rating": string,"p_ticket": string }; Returns: undefined
                           },
"read_document":
{ Args: { "p_asset": string }; Returns: undefined
                           },
"receive_lead":
{ Args: { "p_consent": string,"p_external": string,"p_from": string,"p_key": string,"p_kind": string,"p_lead": Json,"p_message": string,"p_source": string,"p_test": boolean }; Returns: string
                           },
"receive_whatsapp":
{ Args: { "p_at": string,"p_body": string,"p_contact": string,"p_id": string,"p_kind": string,"p_name": string,"p_phone": string,"p_phone_number_id": string }; Returns: boolean
                           },
"record_ad_running":
{ Args: { "p_plan": string,"p_running": boolean }; Returns: undefined
                           },
"record_ai_run":
{ Args: { "p_agent": string,"p_error": string,"p_input_tokens": number,"p_job": string,"p_latency_ms": number,"p_model": string,"p_output_tokens": number,"p_provider": string,"p_status": string,"p_task": string,"p_tenant": string }; Returns: undefined
                           },
"record_autopay_approval":
{ Args: { "p_amount": number,"p_label": string,"p_payment": string,"p_provider": string,"p_provider_order_id": string,"p_token": string }; Returns: string
                           },
"record_consent":
{ Args: { "p_document": string,"p_ip"?: unknown,"p_user"?: string,"p_user_agent"?: string,"p_version": string }; Returns: undefined
                           },
"record_delivery":
{ Args: { "p_channel": string,"p_post": string,"p_status": string,"p_url": string }; Returns: undefined
                           },
"record_payment":
{ Args: { "p_amount": number,"p_currency": string,"p_method"?: string,"p_provider": string,"p_provider_order_id": string,"p_provider_payment_id": string }; Returns: Json
                           },
"record_payment_failure":
{ Args: { "p_amount": number,"p_currency": string,"p_provider": string,"p_provider_order_id": string,"p_provider_payment_id": string,"p_reason": string }; Returns: Json
                           },
"record_refund":
{ Args: { "p_amount": number,"p_currency": string,"p_failure"?: string,"p_provider": string,"p_provider_payment_id": string,"p_provider_refund_id": string,"p_refund": string,"p_status": string }; Returns: string
                           },
"record_site_error":
{ Args: { "p_digest": string,"p_message": string,"p_path": string,"p_place": string,"p_release": string }; Returns: undefined
                           },
"register_device":
{ Args: { "p_address": string,"p_platform": string }; Returns: undefined
                           },
"release_usage":
{ Args: { "p_reservation": string }; Returns: Json
                           },
"remove_page_domain":
{ Args: { "p_domain": string }; Returns: Json
                           },
"remove_social_account":
{ Args: { "p_account": string }; Returns: undefined
                           },
"remove_whatsapp_template":
{ Args: { "p_template": string }; Returns: undefined
                           },
"repeat_site_check":
{ Args: { "p_repeats": string,"p_site": string }; Returns: undefined
                           },
"reply_to_ticket":
{ Args: { "p_body": string,"p_ticket": string }; Returns: string
                           },
"report_landing_page":
{ Args: { "p_details": string,"p_email": string,"p_reason": string,"p_slug": string }; Returns: boolean
                           },
"request_command":
{ Args: { "p_brand": string,"p_idempotency_key": string,"p_request": string,"p_tenant": string }; Returns: string
                           },
"request_email_approval":
{ Args: { "p_email": string,"p_expected": string,"p_note": string }; Returns: undefined
                           },
"request_post":
{ Args: { "p_asset": string,"p_brand": string,"p_brief": Json,"p_captions": Json,"p_channels": (string)[],"p_design": string,"p_idempotency_key": string,"p_post": string,"p_scheduled_at": string,"p_tenant": string,"p_title": string }; Returns: string
                           },
"request_post_plan":
{ Args: { "p_about": string,"p_brand": string,"p_channels": (string)[],"p_details": Json,"p_from": string,"p_idempotency_key": string,"p_language": string,"p_tenant": string,"p_time": string,"p_to": string,"p_weekdays": (number)[] }; Returns: string
                           },
"request_poster":
{ Args: { "p_brand": string,"p_brief": Json,"p_design": string,"p_format": string,"p_idempotency_key": string,"p_name": string,"p_tenant": string }; Returns: string
                           },
"request_site_check":
{ Args: { "p_site": string }; Returns: string
                           },
"request_upgrade":
{ Args: { "p_feature": string,"p_tenant": string }; Returns: undefined
                           },
"reserve_usage":
{ Args: { "p_amount": number,"p_feature": string,"p_idempotency_key": string,"p_tenant": string,"p_ttl_seconds"?: number }; Returns: Json
                           },
"restore_automation":
{ Args: { "p_automation": string,"p_from": string }; Returns: undefined
                           },
"restore_landing_page":
{ Args: { "p_from": string,"p_page": string }; Returns: undefined
                           },
"review_landing_page":
{ Args: { "p_do": string,"p_note": string,"p_page": string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"run_ad_alerts":
{ Args: { "p_now"?: string }; Returns: number
                           },
"run_appointment_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_auto_posts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_automations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_autopay":
{ Args: { "p_provider": string }; Returns: Json
                           },
"run_autopilots":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_command":
{ Args: { "p_command": string,"p_version": number }; Returns: Json
                           },
"run_lead_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_lead_scores":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_post_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_provisioning":
{ Args: { "p_order": string }; Returns: Json
                           },
"run_report_mails":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_site_checks":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_subscription_lifecycle":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"run_support":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_task_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"save_ad_plan":
{ Args: { "p_brand": string,"p_brief": Json,"p_content": Json,"p_daily_budget_minor": number,"p_design": string,"p_details": Json,"p_expected": string,"p_from": string,"p_goal": string,"p_idempotency_key": string,"p_name": string,"p_plan": string,"p_platform": string,"p_target_cost_minor": number,"p_tenant": string,"p_to": string,"p_url": string,"p_write": boolean }; Returns: string
                           },
"save_ad_results":
{ Args: { "p_amount_minor": number,"p_clicks": number,"p_entry": string,"p_from": string,"p_impressions": number,"p_plan": string,"p_results": number,"p_to": string }; Returns: string
                           },
"save_ad_spend":
{ Args: { "p_amount_minor": number,"p_brand": string,"p_campaign": string,"p_from": string,"p_source": string,"p_spend": string,"p_tenant": string,"p_to": string }; Returns: string
                           },
"save_asset":
{ Args: { "p_about": string,"p_asset": string,"p_folder": string,"p_name": string,"p_rights": string,"p_rights_note": string,"p_rights_until": string,"p_tags": (string)[] }; Returns: undefined
                           },
"save_automation":
{ Args: { "p_automation": string,"p_brand": string,"p_config": Json,"p_name": string,"p_steps": Json,"p_tenant": string,"p_trigger": string,"p_version": number }; Returns: string
                           },
"save_autopilot":
{ Args: { "p_about": string,"p_approves": boolean,"p_blocked": (string)[],"p_brand": string,"p_channels": (string)[],"p_details": Json,"p_language": string,"p_on": boolean,"p_photos": boolean,"p_tenant": string,"p_time": string,"p_weekdays": (number)[] }; Returns: string
                           },
"save_booking_page":
{ Args: { "p_brand": string,"p_fields": Json,"p_hosts": (string)[],"p_page": string,"p_tenant": string }; Returns: string
                           },
"save_calendar_entry":
{ Args: { "p_brand": string,"p_entry": string,"p_from": string,"p_kind": string,"p_notes": string,"p_tenant": string,"p_title": string,"p_to": string }; Returns: string
                           },
"save_chat_tags":
{ Args: { "p_chat": string,"p_tags": (string)[] }; Returns: undefined
                           },
"save_command_step":
{ Args: { "p_details": Json,"p_step": string,"p_title": string,"p_version": number }; Returns: undefined
                           },
"save_design_version":
{ Args: { "p_design": string,"p_document": Json,"p_expected": string }; Returns: string
                           },
"save_email":
{ Args: { "p_audience": string,"p_brand": string,"p_brief": Json,"p_content": Json,"p_email": string,"p_expected": string,"p_idempotency_key": string,"p_name": string,"p_preview": string,"p_subject": string,"p_tenant": string,"p_write": boolean }; Returns: Json
                           },
"save_email_sender":
{ Args: { "p_address": string,"p_brand": string,"p_from_name": string,"p_reply_to": string,"p_tenant": string }; Returns: undefined
                           },
"save_fact":
{ Args: { "p_body": string,"p_brand": string,"p_fact": string,"p_kind": string,"p_source": string,"p_tenant": string,"p_title": string }; Returns: string
                           },
"save_landing_page":
{ Args: { "p_content": Json,"p_name": string,"p_page": string,"p_slug": string,"p_version": number }; Returns: number
                           },
"save_lead_form":
{ Args: { "p_assign_to": string,"p_brand": string,"p_form": string,"p_intro": string,"p_open": boolean,"p_options": (string)[],"p_tenant": string,"p_thanks": string,"p_title": string }; Returns: string
                           },
"save_lead_rule":
{ Args: { "p_data": Json,"p_people": (string)[],"p_rule": string,"p_tenant": string }; Returns: string
                           },
"save_lead_source":
{ Args: { "p_assign_to": string,"p_brand": string,"p_kind": string,"p_name": string,"p_open": boolean,"p_source": string,"p_tenant": string }; Returns: Json
                           },
"save_lead_stages":
{ Args: { "p_stages": Json,"p_tenant": string }; Returns: undefined
                           },
"save_look":
{ Args: { "p_colour": string,"p_logo": string,"p_name": string,"p_on": boolean,"p_tenant": string }; Returns: string
                           },
"save_media_folder":
{ Args: { "p_brand": string,"p_folder": string,"p_name": string,"p_tenant": string }; Returns: string
                           },
"save_notification_settings":
{ Args: { "p_settings": Json,"p_tenant": string }; Returns: undefined
                           },
"save_plan_post":
{ Args: { "p_at": string,"p_item": string,"p_message": string,"p_objective": string,"p_offer": string,"p_title": string,"p_version": number }; Returns: undefined
                           },
"save_post":
{ Args: { "p_asset": string,"p_captions": Json,"p_design": string,"p_expected": string,"p_post": string,"p_title": string }; Returns: string
                           },
"save_quick_reply":
{ Args: { "p_body": string,"p_reply": string,"p_tenant": string,"p_title": string }; Returns: string
                           },
"save_report_mail":
{ Args: { "p_brand": string,"p_every": string,"p_hour": number,"p_mail": string,"p_readers": (string)[],"p_tenant": string,"p_weekday": number }; Returns: string
                           },
"save_role":
{ Args: { "p_name": string,"p_permissions": (string)[],"p_role": string,"p_tenant": string }; Returns: string
                           },
"save_site_topics":
{ Args: { "p_site": string,"p_topics": (string)[] }; Returns: undefined
                           },
"save_strategy":
{ Args: { "p_audience": string,"p_brand": string,"p_budget_minor": number,"p_channels": Json,"p_from": string,"p_goal": string,"p_leads": number,"p_message": string,"p_name": string,"p_notes": string,"p_strategy": string,"p_tenant": string,"p_to": string,"p_version": number,"p_won": number }; Returns: string
                           },
"save_task":
{ Args: { "p_assign_to": string,"p_brand": string,"p_details": string,"p_due": string,"p_lead": string,"p_priority": string,"p_repeats": string,"p_task": string,"p_tenant": string,"p_title": string,"p_version": number }; Returns: string
                           },
"save_video":
{ Args: { "p_brand": string,"p_brief": Json,"p_document": Json,"p_expected": string,"p_idempotency_key": string,"p_name": string,"p_shape": string,"p_tenant": string,"p_video": string,"p_write": boolean }; Returns: string
                           },
"save_voice_assistant":
{ Args: { "p_brand": string,"p_closing": string,"p_days": (number)[],"p_from": number,"p_greeting": string,"p_language": string,"p_max_minutes": number,"p_on": boolean,"p_questions": (string)[],"p_tenant": string,"p_to": number }; Returns: string
                           },
"save_webhook":
{ Args: { "p_name": string,"p_tenant": string,"p_url": string,"p_webhook": string }; Returns: string
                           },
"save_whatsapp_number":
{ Args: { "p_handover": string,"p_intro": string,"p_make_leads": boolean,"p_mode": string,"p_name": string,"p_number": string,"p_on": boolean }; Returns: undefined
                           },
"save_whatsapp_template":
{ Args: { "p_body": string,"p_category": string,"p_footer": string,"p_language": string,"p_number": string,"p_samples": (string)[],"p_template": string,"p_title": string }; Returns: string
                           },
"schedule_email":
{ Args: { "p_at": string,"p_email": string,"p_expected": string }; Returns: undefined
                           },
"schedule_plan_change":
{ Args: { "p_interval": string,"p_tenant": string,"p_version": string }; Returns: undefined
                           },
"schedule_post":
{ Args: { "p_at": string,"p_post": string }; Returns: undefined
                           },
"search_workspace":
{ Args: { "p_query": string,"p_tenant": string }; Returns: {
              "detail": string,"id": string,"kind": string,"title": string
            }[]
                           },
"second_step_gate":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"second_step_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"send_chat_reply":
{ Args: { "p_body": string,"p_chat": string,"p_key": string,"p_seen": number,"p_with_ai": boolean }; Returns: number
                           },
"send_chat_template":
{ Args: { "p_chat": string,"p_key": string,"p_template": string,"p_values": (string)[] }; Returns: number
                           },
"send_lead_template":
{ Args: { "p_key": string,"p_lead": string,"p_template": string,"p_values": (string)[] }; Returns: string
                           },
"send_post_now":
{ Args: { "p_channel": string,"p_post": string }; Returns: undefined
                           },
"send_test_email":
{ Args: { "p_email": string,"p_expected": string }; Returns: undefined
                           },
"set_ai_settings":
{ Args: { "p_allow_external": boolean,"p_tenant": string }; Returns: undefined
                           },
"set_cancel_at_period_end":
{ Args: { "p_cancel": boolean,"p_tenant": string }; Returns: undefined
                           },
"set_chat_mode":
{ Args: { "p_chat": string,"p_mode": string }; Returns: undefined
                           },
"set_email_choice":
{ Args: { "p_on": boolean,"p_token": string }; Returns: undefined
                           },
"set_email_use":
{ Args: { "p_email": string,"p_expected": string,"p_follow_up": boolean }; Returns: undefined
                           },
"set_lead_follow_up":
{ Args: { "p_at": string,"p_lead": string,"p_note": string }; Returns: undefined
                           },
"set_lead_rotation":
{ Args: { "p_tenant": string,"p_users": (string)[] }; Returns: undefined
                           },
"set_page_domain_home":
{ Args: { "p_domain": string,"p_home": string }; Returns: undefined
                           },
"set_second_step_rule":
{ Args: { "p_on": boolean,"p_tenant": string }; Returns: undefined
                           },
"set_social_account":
{ Args: { "p_account": string,"p_on": boolean }; Returns: undefined
                           },
"set_strategy_status":
{ Args: { "p_status": string,"p_strategy": string }; Returns: undefined
                           },
"set_task_status":
{ Args: { "p_status": string,"p_task": string }; Returns: undefined
                           },
"set_task_step":
{ Args: { "p_done": boolean,"p_step": string }; Returns: undefined
                           },
"skip_command_step":
{ Args: { "p_skip": boolean,"p_step": string,"p_version": number }; Returns: undefined
                           },
"skip_plan_post":
{ Args: { "p_item": string,"p_skip": boolean,"p_version": number }; Returns: undefined
                           },
"solve_ticket":
{ Args: { "p_ticket": string }; Returns: undefined
                           },
"speak_as_caller":
{ Args: { "p_call": string,"p_seen": number,"p_text": string }; Returns: undefined
                           },
"start_page_test":
{ Args: { "p_page": string,"p_testimonials_real": boolean,"p_version": number }; Returns: string
                           },
"start_practice_call":
{ Args: { "p_assistant": string,"p_direction": string,"p_lead": string }; Returns: string
                           },
"start_social_practice":
{ Args: { "p_brand": string,"p_tenant": string }; Returns: undefined
                           },
"start_trial":
{ Args: { "p_company": Json,"p_interval": string,"p_user": string,"p_version": string }; Returns: string
                           },
"start_whatsapp_practice":
{ Args: { "p_brand": string,"p_tenant": string }; Returns: string
                           },
"stop_all_calls":
{ Args: { "p_stop": boolean,"p_tenant": string }; Returns: undefined
                           },
"stop_autopay":
{ Args: { "p_tenant": string }; Returns: undefined
                           },
"stop_autopilot":
{ Args: { "p_brand": string,"p_tenant": string }; Returns: Json
                           },
"submit_ad_plan":
{ Args: { "p_note": string,"p_plan": string,"p_revision": string }; Returns: string
                           },
"submit_design":
{ Args: { "p_design": string,"p_note": string,"p_version": string }; Returns: string
                           },
"submit_landing_page":
{ Args: { "p_consent": string,"p_lead": Json,"p_message": string,"p_slug": string,"p_token": string,"p_utm": Json,"p_variant"?: string }; Returns: boolean
                           },
"submit_lead_form":
{ Args: { "p_consent": string,"p_lead": Json,"p_message": string,"p_token": string,"p_utm": Json }; Returns: boolean
                           },
"submit_post":
{ Args: { "p_note": string,"p_post": string,"p_version": string }; Returns: string
                           },
"submit_video":
{ Args: { "p_note": string,"p_render": string,"p_video": string }; Returns: string
                           },
"submit_whatsapp_template":
{ Args: { "p_template": string }; Returns: string
                           },
"task_people":
{ Args: { "p_task": string }; Returns: {
              "name": string,"user_id": string
            }[]
                           },
"test_automation":
{ Args: { "p_automation": string,"p_lead": string }; Returns: Json
                           },
"test_lead_rules":
{ Args: { "p_brand": string,"p_lead": Json,"p_source": string,"p_tenant": string }; Returns: Json
                           },
"test_webhook":
{ Args: { "p_webhook": string }; Returns: undefined
                           },
"turn_off_automation":
{ Args: { "p_automation": string }; Returns: undefined
                           },
"turn_on_automation":
{ Args: { "p_automation": string,"p_version": number }; Returns: undefined
                           },
"unblock_number":
{ Args: { "p_block": string,"p_tenant": string }; Returns: undefined
                           },
"unpublish_landing_page":
{ Args: { "p_page": string }; Returns: undefined
                           },
"update_company":
{ Args: { "p_company": Json,"p_profile"?: Json,"p_tenant": string }; Returns: undefined
                           },
"update_lead":
{ Args: { "p_consent": string,"p_fields": Json,"p_lead": string,"p_source": string,"p_version": number }; Returns: undefined
                           },
"update_member":
{ Args: { "p_brand_ids"?: (string)[],"p_membership": string,"p_role": string,"p_status": string,"p_tenant": string }; Returns: undefined
                           },
"use_recovery_code":
{ Args: { "p_code": string,"p_user": string }; Returns: boolean
                           },
"webhook_secret":
{ Args: { "p_webhook": string }; Returns: string
                           },
"whatsapp_delivery":
{ Args: { "p_error": string,"p_id": string,"p_status": string }; Returns: boolean
                           },
"whatsapp_template_news":
{ Args: { "p_category": string,"p_name": string,"p_provider_id": string,"p_reason": string,"p_status": string,"p_waba": string }; Returns: boolean
                           },
"why_lead_score":
{ Args: { "p_lead": string }; Returns: {
              "points": number,"reason": string
            }[]
                           },
"workspace_look":
{ Args: { "p_tenant": string }; Returns: Json
                           },
"write_as_customer":
{ Args: { "p_chat": string,"p_name": string,"p_number": string,"p_text": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
