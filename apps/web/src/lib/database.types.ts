
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "addons": {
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
                },"brands": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"id": string,"name": string,"primary_color": string | null,"secondary_color": string | null,"status": string,"tenant_id": string,"tone_of_voice": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name": string,"primary_color"?: string | null,"secondary_color"?: string | null,"status"?: string,"tenant_id": string,"tone_of_voice"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name"?: string,"primary_color"?: string | null,"secondary_color"?: string | null,"status"?: string,"tenant_id"?: string,"tone_of_voice"?: string,"updated_at"?: string,"website"?: string | null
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
                    "business_category": string | null,"business_profile": NonNullable<Json>,"city": string | null,"country": string,"created_at": string,"created_by": string | null,"gstin": string | null,"id": string,"name": string,"onboarding_completed_at": string | null,"slug": string,"source": string,"state": string | null,"status": string,"status_reason": string | null,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_category"?: string | null,"business_profile"?: NonNullable<Json>,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"gstin"?: string | null,"id"?: string,"name": string,"onboarding_completed_at"?: string | null,"slug": string,"source"?: string,"state"?: string | null,"status"?: string,"status_reason"?: string | null,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "business_category"?: string | null,"business_profile"?: NonNullable<Json>,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"gstin"?: string | null,"id"?: string,"name"?: string,"onboarding_completed_at"?: string | null,"slug"?: string,"source"?: string,"state"?: string | null,"status"?: string,"status_reason"?: string | null,"updated_at"?: string,"website"?: string | null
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
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"admin_assign_subscription":
{ Args: { "p_amount": number,"p_ends_at": string,"p_interval": string,"p_mode": string,"p_note": string,"p_plan_version": string,"p_tenant": string }; Returns: undefined
                           },
"admin_clear_override":
{ Args: { "p_feature": string,"p_tenant": string }; Returns: undefined
                           },
"admin_create_company":
{ Args: { "p_amount": number,"p_company": Json,"p_ends_at": string,"p_interval": string,"p_mode": string,"p_note"?: string,"p_owner_email": string,"p_plan_version": string }; Returns: string
                           },
"admin_dashboard":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_end_support_access":
{ Args: { "p_tenant": string }; Returns: undefined
                           },
"admin_grant_support_access":
{ Args: { "p_minutes"?: number,"p_reason": string,"p_tenant": string }; Returns: string
                           },
"admin_retry_provisioning":
{ Args: { "p_order": string }; Returns: Json
                           },
"admin_save_plan":
{ Args: { "p_entitlements": Json,"p_meta": Json,"p_plan": string,"p_prices": Json }; Returns: string
                           },
"admin_save_setting":
{ Args: { "p_key": string,"p_value": Json }; Returns: undefined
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
"attach_provider_order":
{ Args: { "p_order": string,"p_provider_order_id": string }; Returns: string
                           },
"authorize_action":
{ Args: { "p_brand"?: string,"p_permission": string,"p_tenant": string }; Returns: Json
                           },
"cancel_addon":
{ Args: { "p_subscription_addon": string }; Returns: undefined
                           },
"check_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"clear_scheduled_change":
{ Args: { "p_tenant": string }; Returns: undefined
                           },
"complete_free_order":
{ Args: { "p_order": string }; Returns: undefined
                           },
"consume_usage":
{ Args: { "p_actual"?: number,"p_reservation": string }; Returns: Json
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
"delete_role":
{ Args: { "p_role": string,"p_tenant": string }; Returns: undefined
                           },
"get_entitlements":
{ Args: { "p_tenant": string }; Returns: {
              "can_consume": boolean,"category": string,"consumed": number,"description": string,"feature_key": string,"has_access": boolean,"is_unlimited": boolean,"limit_type": string,"limit_value": number,"name": string,"period_start": string,"release_status": string,"remaining": number,"requires_feature": string,"reserved": number,"resets_at": string,"sort_order": number,"state": string,"unit": string
            }[]
                           },
"get_public_catalog":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"invite_member":
{ Args: { "p_brand_ids"?: (string)[],"p_email": string,"p_role": string,"p_tenant": string }; Returns: string
                           },
"preview_invitation":
{ Args: { "p_token": string }; Returns: Json
                           },
"quote_order":
{ Args: { "p_addon"?: string,"p_country"?: string,"p_coupon"?: string,"p_currency"?: string,"p_interval"?: string,"p_kind": string,"p_quantity"?: number,"p_state"?: string,"p_tenant": string,"p_user": string,"p_version"?: string }; Returns: Json
                           },
"record_consent":
{ Args: { "p_document": string,"p_ip"?: unknown,"p_user"?: string,"p_user_agent"?: string,"p_version": string }; Returns: undefined
                           },
"record_payment":
{ Args: { "p_amount": number,"p_currency": string,"p_method"?: string,"p_provider": string,"p_provider_order_id": string,"p_provider_payment_id": string }; Returns: Json
                           },
"record_payment_failure":
{ Args: { "p_amount": number,"p_currency": string,"p_provider": string,"p_provider_order_id": string,"p_provider_payment_id": string,"p_reason": string }; Returns: Json
                           },
"release_usage":
{ Args: { "p_reservation": string }; Returns: Json
                           },
"request_upgrade":
{ Args: { "p_feature": string,"p_tenant": string }; Returns: undefined
                           },
"reserve_usage":
{ Args: { "p_amount": number,"p_feature": string,"p_idempotency_key": string,"p_tenant": string,"p_ttl_seconds"?: number }; Returns: Json
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"run_provisioning":
{ Args: { "p_order": string }; Returns: Json
                           },
"run_subscription_lifecycle":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"save_role":
{ Args: { "p_name": string,"p_permissions": (string)[],"p_role": string,"p_tenant": string }; Returns: string
                           },
"schedule_plan_change":
{ Args: { "p_interval": string,"p_tenant": string,"p_version": string }; Returns: undefined
                           },
"set_cancel_at_period_end":
{ Args: { "p_cancel": boolean,"p_tenant": string }; Returns: undefined
                           },
"start_trial":
{ Args: { "p_company": Json,"p_interval": string,"p_user": string,"p_version": string }; Returns: string
                           },
"update_company":
{ Args: { "p_company": Json,"p_profile"?: Json,"p_tenant": string }; Returns: undefined
                           },
"update_member":
{ Args: { "p_brand_ids"?: (string)[],"p_membership": string,"p_role": string,"p_status": string,"p_tenant": string }; Returns: undefined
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
