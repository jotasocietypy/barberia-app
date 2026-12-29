
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "account_codes": {
                  Row: {
                    "attempts": number,"code_hash": string,"created_at": string,"expires_at": string,"id": string,"new_email": string | null,"purpose": string,"session_id": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"created_at"?: string,"expires_at": string,"id"?: string,"new_email"?: string | null,"purpose": string,"session_id": string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"new_email"?: string | null,"purpose"?: string,"session_id"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"appointment_lines": {
                  Row: {
                    "appointment_id": string,"id": string,"minutes": number,"name": string,"position": number,"price": number,"service_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"id"?: string,"minutes": number,"name": string,"position"?: number,"price": number,"service_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "appointment_id"?: string,"id"?: string,"minutes"?: number,"name"?: string,"position"?: number,"price"?: number,"service_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_lines_appointment_id_tenant_id_fkey"
      columns: ["appointment_id","tenant_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "appointment_lines_service_id_tenant_id_fkey"
      columns: ["service_id","tenant_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","tenant_id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "attended_at": string | null,"barber_id": string,"blocked_until": string,"cancelled_at": string | null,"code_hash": string | null,"created_at": string,"created_by": string | null,"customer_name": string,"customer_phone": string,"customer_whatsapp": string,"ends_at": string,"id": string,"reschedule_count": number,"rescheduled_at": string | null,"source": string,"starts_at": string,"status": string,"tenant_id": string,"total_minutes": number,"total_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attended_at"?: string | null,"barber_id": string,"blocked_until": string,"cancelled_at"?: string | null,"code_hash"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_name": string,"customer_phone"?: string,"customer_whatsapp"?: string,"ends_at": string,"id"?: string,"reschedule_count"?: number,"rescheduled_at"?: string | null,"source"?: string,"starts_at": string,"status"?: string,"tenant_id": string,"total_minutes": number,"total_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "attended_at"?: string | null,"barber_id"?: string,"blocked_until"?: string,"cancelled_at"?: string | null,"code_hash"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_name"?: string,"customer_phone"?: string,"customer_whatsapp"?: string,"ends_at"?: string,"id"?: string,"reschedule_count"?: number,"rescheduled_at"?: string | null,"source"?: string,"starts_at"?: string,"status"?: string,"tenant_id"?: string,"total_minutes"?: number,"total_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_barber_id_tenant_id_fkey"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "appointments_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"barber_hours": {
                  Row: {
                    "barber_id": string,"close_min": number,"is_open": boolean,"open_min": number,"tenant_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id": string,"close_min"?: number,"is_open"?: boolean,"open_min"?: number,"tenant_id": string,"weekday": number
                  }
                  Update: {
                    "barber_id"?: string,"close_min"?: number,"is_open"?: boolean,"open_min"?: number,"tenant_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "barber_hours_barber_id_tenant_id_fkey"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    }
                  ]
                },"barbers": {
                  Row: {
                    "active": boolean,"cleanup_minutes": number | null,"commission_pct": number,"created_at": string,"id": string,"name": string,"position": number,"specialty": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cleanup_minutes"?: number | null,"commission_pct"?: number,"created_at"?: string,"id"?: string,"name": string,"position"?: number,"specialty"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"cleanup_minutes"?: number | null,"commission_pct"?: number,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"specialty"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "barbers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_movements": {
                  Row: {
                    "amount": number,"appointment_id": string | null,"barber_id": string | null,"concept": string,"created_at": string,"created_by": string | null,"id": string,"method": string,"occurred_at": string,"tenant_id": string,"type": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"appointment_id"?: string | null,"barber_id"?: string | null,"concept"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method": string,"occurred_at"?: string,"tenant_id": string,"type": string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"appointment_id"?: string | null,"barber_id"?: string | null,"concept"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method"?: string,"occurred_at"?: string,"tenant_id"?: string,"type"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_movements_appointment_id_tenant_id_fkey"
      columns: ["appointment_id","tenant_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "cash_movements_barber_id_tenant_id_fkey"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "cash_movements_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "id": string,"name": string,"position": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"position"?: number,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"name"?: string,"position"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"closures": {
                  Row: {
                    "barber_id": string | null,"created_at": string,"ends_on": string,"id": string,"kind": string,"reason": string,"starts_on": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id"?: string | null,"created_at"?: string,"ends_on": string,"id"?: string,"kind"?: string,"reason"?: string,"starts_on": string,"tenant_id": string
                  }
                  Update: {
                    "barber_id"?: string | null,"created_at"?: string,"ends_on"?: string,"id"?: string,"kind"?: string,"reason"?: string,"starts_on"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "closures_barber_id_tenant_id_fkey"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "closures_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"day_openings": {
                  Row: {
                    "barber_id": string | null,"close_min": number | null,"created_at": string,"date": string,"id": string,"open_min": number | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barber_id"?: string | null,"close_min"?: number | null,"created_at"?: string,"date": string,"id"?: string,"open_min"?: number | null,"tenant_id": string
                  }
                  Update: {
                    "barber_id"?: string | null,"close_min"?: number | null,"created_at"?: string,"date"?: string,"id"?: string,"open_min"?: number | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "day_openings_barber_id_tenant_id_fkey"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "day_openings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"holidays": {
                  Row: {
                    "country": string,"date": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country"?: string,"date": string,"name": string
                  }
                  Update: {
                    "country"?: string,"date"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"mail_sends": {
                  Row: {
                    "key": string,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"sent_at"?: string
                  }
                  Update: {
                    "key"?: string,"sent_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"memberships": {
                  Row: {
                    "active": boolean,"barber_id": string | null,"created_at": string,"id": string,"role_code": string,"tenant_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"barber_id"?: string | null,"created_at"?: string,"id"?: string,"role_code": string,"tenant_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"barber_id"?: string | null,"created_at"?: string,"id"?: string,"role_code"?: string,"tenant_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_barber_fk"
      columns: ["barber_id","tenant_id"]
isOneToOne: false
      referencedRelation: "barbers"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "memberships_role_code_fkey"
      columns: ["role_code"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "memberships_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"modules": {
                  Row: {
                    "code": string,"description": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"name": string
                  }
                  Update: {
                    "code"?: string,"description"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"description": string,"module_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"module_code"?: string | null
                  }
                  Update: {
                    "code"?: string,"description"?: string,"module_code"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "permissions_module_code_fkey"
      columns: ["module_code"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["code"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "active": boolean,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_settings": {
                  Row: {
                    "default_grace_days": number,"id": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "default_grace_days"?: number,"id"?: boolean
                  }
                  Update: {
                    "default_grace_days"?: number,"id"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"reserved_slugs": {
                  Row: {
                    "slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "slug": string
                  }
                  Update: {
                    "slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_code": string,"role_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_code": string,"role_code": string
                  }
                  Update: {
                    "permission_code"?: string,"role_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_code_fkey"
      columns: ["permission_code"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "role_permissions_role_code_fkey"
      columns: ["role_code"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["code"]
    }
                  ]
                },"roles": {
                  Row: {
                    "code": string,"description": string,"is_system": boolean,"name": string,"requires_barber": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"is_system"?: boolean,"name": string,"requires_barber"?: boolean
                  }
                  Update: {
                    "code"?: string,"description"?: string,"is_system"?: boolean,"name"?: string,"requires_barber"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"category_id": string | null,"created_at": string,"deleted_at": string | null,"description": string,"id": string,"minutes": number,"name": string,"photo_ids": (string)[],"position": number,"price": number,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"minutes": number,"name": string,"photo_ids"?: (string)[],"position"?: number,"price": number,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"minutes"?: number,"name"?: string,"photo_ids"?: (string)[],"position"?: number,"price"?: number,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_category_id_tenant_id_fkey"
      columns: ["category_id","tenant_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id","tenant_id"]
    },{
      foreignKeyName: "services_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"support_sessions": {
                  Row: {
                    "admin_user_id": string,"edit_until": string | null,"id": string,"started_at": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_user_id": string,"edit_until"?: string | null,"id"?: string,"started_at"?: string,"tenant_id": string
                  }
                  Update: {
                    "admin_user_id"?: string,"edit_until"?: string | null,"id"?: string,"started_at"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_sessions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_modules": {
                  Row: {
                    "enabled": boolean,"module_code": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"module_code": string,"tenant_id": string
                  }
                  Update: {
                    "enabled"?: boolean,"module_code"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_modules_module_code_fkey"
      columns: ["module_code"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "tenant_modules_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_settings": {
                  Row: {
                    "address": string,"body_font": string,"business_name": string,"cancel_grace_minutes": number,"cancel_lead_minutes": number,"cleanup_minutes": number,"cover_enabled": boolean,"cover_photo_ids": (string)[],"dark_color": string,"first_free_mode": string,"footer_show_address": boolean,"footer_show_instagram": boolean,"footer_show_today": boolean,"footer_show_whatsapp": boolean,"footer_text": string,"grid_minutes": number,"heading_font": string,"instagram": string,"landing_mode": string,"max_active_per_phone": number,"max_advance_days": number,"max_reschedules": number,"min_lead_minutes": number,"primary_color": string,"shop_whatsapp": string,"tagline": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"body_font"?: string,"business_name"?: string,"cancel_grace_minutes"?: number,"cancel_lead_minutes"?: number,"cleanup_minutes"?: number,"cover_enabled"?: boolean,"cover_photo_ids"?: (string)[],"dark_color"?: string,"first_free_mode"?: string,"footer_show_address"?: boolean,"footer_show_instagram"?: boolean,"footer_show_today"?: boolean,"footer_show_whatsapp"?: boolean,"footer_text"?: string,"grid_minutes"?: number,"heading_font"?: string,"instagram"?: string,"landing_mode"?: string,"max_active_per_phone"?: number,"max_advance_days"?: number,"max_reschedules"?: number,"min_lead_minutes"?: number,"primary_color"?: string,"shop_whatsapp"?: string,"tagline"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"body_font"?: string,"business_name"?: string,"cancel_grace_minutes"?: number,"cancel_lead_minutes"?: number,"cleanup_minutes"?: number,"cover_enabled"?: boolean,"cover_photo_ids"?: (string)[],"dark_color"?: string,"first_free_mode"?: string,"footer_show_address"?: boolean,"footer_show_instagram"?: boolean,"footer_show_today"?: boolean,"footer_show_whatsapp"?: boolean,"footer_text"?: string,"grid_minutes"?: number,"heading_font"?: string,"instagram"?: string,"landing_mode"?: string,"max_active_per_phone"?: number,"max_advance_days"?: number,"max_reschedules"?: number,"min_lead_minutes"?: number,"primary_color"?: string,"shop_whatsapp"?: string,"tagline"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "active_until": string | null,"country": string,"created_at": string,"grace_days_override": number | null,"id": string,"name": string,"slug": string,"status": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_until"?: string | null,"country"?: string,"created_at"?: string,"grace_days_override"?: number | null,"id"?: string,"name": string,"slug": string,"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "active_until"?: string | null,"country"?: string,"created_at"?: string,"grace_days_override"?: number | null,"id"?: string,"name"?: string,"slug"?: string,"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "barber_day_window":
{ Args: { "p_barber": string,"p_date": string }; Returns: {
              "close_min": number,"open_min": number
            }[]
                           },
"can_read_tenant":
{ Args: { "p_tenant": string }; Returns: boolean
                           },
"can_view_agenda_of":
{ Args: { "p_barber": string,"p_tenant": string }; Returns: boolean
                           },
"cancel_appointment":
{ Args: { "p_id": string }; Returns: {
              "attended_at": string | null,
"barber_id": string,
"blocked_until": string,
"cancelled_at": string | null,
"code_hash": string | null,
"created_at": string,
"created_by": string | null,
"customer_name": string,
"customer_phone": string,
"customer_whatsapp": string,
"ends_at": string,
"id": string,
"reschedule_count": number,
"rescheduled_at": string | null,
"source": string,
"starts_at": string,
"status": string,
"tenant_id": string,
"total_minutes": number,
"total_price": number,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "appointments"
        isOneToOne: false
        isSetofReturn: true
      } },
"cancel_by_code":
{ Args: { "p_code_hash": string,"p_tenant": string }; Returns: Database["public"]['CompositeTypes']["public_appointment_view"][]
                          SetofOptions: {
        from: "*"
        to: "public_appointment_view"
        isOneToOne: false
        isSetofReturn: true
      } },
"check_code_hash":
{ Args: { "p_code_hash": string }; Returns: undefined
                           },
"clean_customer_name":
{ Args: { "p_name": string }; Returns: string
                           },
"create_booking":
{ Args: { "p_barber": string,"p_code_hash": string,"p_customer_name": string,"p_customer_phone": string,"p_customer_whatsapp": string,"p_date": string,"p_service_ids": (string)[],"p_start": number,"p_tenant": string }; Returns: Database["public"]['CompositeTypes']["public_appointment_view"][]
                          SetofOptions: {
        from: "*"
        to: "public_appointment_view"
        isOneToOne: false
        isSetofReturn: true
      } },
"create_counter_appointment":
{ Args: { "p_barber": string,"p_customer_name": string,"p_customer_phone"?: string,"p_customer_whatsapp"?: string,"p_date": string,"p_service_ids": (string)[],"p_start": number,"p_tenant": string }; Returns: {
              "attended_at": string | null,
"barber_id": string,
"blocked_until": string,
"cancelled_at": string | null,
"code_hash": string | null,
"created_at": string,
"created_by": string | null,
"customer_name": string,
"customer_phone": string,
"customer_whatsapp": string,
"ends_at": string,
"id": string,
"reschedule_count": number,
"rescheduled_at": string | null,
"source": string,
"starts_at": string,
"status": string,
"tenant_id": string,
"total_minutes": number,
"total_price": number,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "appointments"
        isOneToOne: false
        isSetofReturn: true
      } },
"current_session_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"deactivate_barber":
{ Args: { "p_barber": string }; Returns: {
              "appointment_id": string,"customer_name": string,"customer_whatsapp": string,"new_barber_id": string,"new_barber_name": string,"starts_at": string
            }[]
                           },
"delete_appointment":
{ Args: { "p_id": string }; Returns: undefined
                           },
"get_appointment_by_code":
{ Args: { "p_code_hash": string,"p_now"?: string,"p_tenant": string }; Returns: Database["public"]['CompositeTypes']["public_appointment_view"][]
                          SetofOptions: {
        from: "*"
        to: "public_appointment_view"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_availability":
{ Args: { "p_barber": string,"p_channel"?: string,"p_date": string,"p_exclude_appointment"?: string,"p_now"?: string,"p_service_ids": (string)[],"p_tenant": string }; Returns: {
              "free": boolean,"start_min": number
            }[]
                           },
"get_open_days":
{ Args: { "p_barber": string,"p_from": string,"p_now"?: string,"p_tenant": string,"p_to": string }; Returns: {
              "day": string
            }[]
                           },
"has_permission":
{ Args: { "p_permission": string,"p_tenant": string }; Returns: boolean
                           },
"is_active_member":
{ Args: { "p_tenant": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_account_code":
{ Args: { "p_new_email"?: string,"p_purpose": string,"p_session": string,"p_user": string }; Returns: string
                           },
"lock_by_code":
{ Args: { "p_code_hash": string,"p_tenant": string }; Returns: string
                           },
"lock_for_panel":
{ Args: { "p_id": string,"p_permission": string,"p_status"?: string }; Returns: string
                           },
"mail_allowed":
{ Args: { "p_key": string }; Returns: boolean
                           },
"mfa_ok":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mfa_reset_target":
{ Args: { "p_membership": string }; Returns: string
                           },
"move_appointment":
{ Args: { "p_barber": string,"p_channel": string,"p_count": boolean,"p_date": string,"p_id": string,"p_start": number }; Returns: string
                           },
"my_barber_id":
{ Args: { "p_tenant": string }; Returns: string
                           },
"my_panel_access":
{ Args: { "p_slug": string }; Returns: {
              "barber_id": string,"barber_name": string,"is_support": boolean,"permissions": (string)[],"role_code": string,"role_name": string,"support_edit_until": string,"tenant_id": string,"tenant_name": string,"tenant_usable": boolean
            }[]
                           },
"my_second_step":
{ Args: Record<PropertyKey, never>; Returns: {
              "required": boolean,"verified": boolean
            }[]
                           },
"needs_second_step":
{ Args: { "p_user": string }; Returns: boolean
                           },
"place_new_appointment":
{ Args: { "p_barber": string,"p_channel": string,"p_code_hash"?: string,"p_created_by"?: string,"p_customer_name"?: string,"p_customer_phone"?: string,"p_customer_whatsapp"?: string,"p_date": string,"p_service_ids": (string)[],"p_start": number,"p_tenant": string }; Returns: string
                           },
"public_appointment":
{ Args: { "p_id": string,"p_now"?: string }; Returns: Database["public"]['CompositeTypes']["public_appointment_view"][]
                          SetofOptions: {
        from: "*"
        to: "public_appointment_view"
        isOneToOne: false
        isSetofReturn: true
      } },
"public_busy_intervals":
{ Args: { "p_barber"?: string,"p_from": string,"p_tenant": string,"p_to": string }; Returns: {
              "barber_id": string,"blocked_until": string,"starts_at": string
            }[]
                           },
"require_permission":
{ Args: { "p_permission": string,"p_tenant": string }; Returns: undefined
                           },
"reschedule_appointment":
{ Args: { "p_barber": string,"p_date": string,"p_id": string,"p_start": number }; Returns: {
              "attended_at": string | null,
"barber_id": string,
"blocked_until": string,
"cancelled_at": string | null,
"code_hash": string | null,
"created_at": string,
"created_by": string | null,
"customer_name": string,
"customer_phone": string,
"customer_whatsapp": string,
"ends_at": string,
"id": string,
"reschedule_count": number,
"rescheduled_at": string | null,
"source": string,
"starts_at": string,
"status": string,
"tenant_id": string,
"total_minutes": number,
"total_price": number,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "appointments"
        isOneToOne: false
        isSetofReturn: true
      } },
"reschedule_by_code":
{ Args: { "p_barber": string,"p_code_hash": string,"p_date": string,"p_start": number,"p_tenant": string }; Returns: Database["public"]['CompositeTypes']["public_appointment_view"][]
                          SetofOptions: {
        from: "*"
        to: "public_appointment_view"
        isOneToOne: false
        isSetofReturn: true
      } },
"services_minutes":
{ Args: { "p_service_ids": (string)[],"p_tenant": string }; Returns: number
                           },
"session_verified":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"set_membership_active":
{ Args: { "p_active": boolean,"p_membership": string }; Returns: undefined
                           },
"shop_day_window":
{ Args: { "p_date": string,"p_tenant": string }; Returns: {
              "close_min": number,"open_min": number
            }[]
                           },
"slot_candidates":
{ Args: { "p_barber": string,"p_channel": string,"p_date": string,"p_exclude"?: string,"p_len": number,"p_now"?: string,"p_start": number,"p_tenant": string }; Returns: {
              "barber_id": string,"cleanup": number,"starts_at": string
            }[]
                           },
"support_can_edit":
{ Args: { "p_tenant": string }; Returns: boolean
                           },
"support_enter":
{ Args: { "p_slug": string }; Returns: string
                           },
"support_set_edit":
{ Args: { "p_minutes": number,"p_slug": string }; Returns: string
                           },
"team_accounts":
{ Args: { "p_tenant": string }; Returns: {
              "active": boolean,"barber_id": string,"barber_name": string,"email": string,"has_mfa": boolean,"is_me": boolean,"last_sign_in_at": string,"membership_id": string,"pending": boolean,"role_code": string,"role_name": string
            }[]
                           },
"tenant_has_module":
{ Args: { "p_module": string,"p_tenant": string }; Returns: boolean
                           },
"tenant_is_usable":
{ Args: { "p_tenant": string }; Returns: boolean
                           },
"validate_new_member":
{ Args: { "p_barber": string,"p_email": string,"p_role": string,"p_tenant": string }; Returns: undefined
                           },
"verify_account_code":
{ Args: { "p_code": string,"p_purpose": string }; Returns: {
              "new_email": string,"status": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "public_appointment_view": {
                        "appointment_id": string | null,"tenant_id": string | null,"barber_id": string | null,"barber_name": string | null,"date": string | null,"start_min": number | null,"total_minutes": number | null,"total_price": number | null,"customer_name": string | null,"status": string | null,"reschedule_count": number | null,"is_past": boolean | null,"minutes_left": number | null,"can_cancel": boolean | null,"can_reschedule": boolean | null,"lines": Json | null
                      }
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
