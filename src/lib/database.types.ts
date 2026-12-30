
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "achievements": {
                  Row: {
                    "active": boolean,"description": string,"glory_title": string | null,"key": string,"metric": string,"name": string,"sort": number,"threshold": number,"token_reward": number,"xp_reward": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"description": string,"glory_title"?: string | null,"key": string,"metric": string,"name": string,"sort"?: number,"threshold": number,"token_reward"?: number,"xp_reward"?: number
                  }
                  Update: {
                    "active"?: boolean,"description"?: string,"glory_title"?: string | null,"key"?: string,"metric"?: string,"name"?: string,"sort"?: number,"threshold"?: number,"token_reward"?: number,"xp_reward"?: number
                  }
                  Relationships: [
                    
                  ]
                },"admin_change_requests": {
                  Row: {
                    "action_type": string,"created_at": string,"current_approvals": number,"executed_at": string | null,"expires_at": string,"id": string,"payload": NonNullable<Json>,"reason": string,"requested_by": string,"required_approvals": number,"status": string,"target_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action_type": string,"created_at"?: string,"current_approvals"?: number,"executed_at"?: string | null,"expires_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"reason": string,"requested_by": string,"required_approvals"?: number,"status"?: string,"target_id"?: string | null
                  }
                  Update: {
                    "action_type"?: string,"created_at"?: string,"current_approvals"?: number,"executed_at"?: string | null,"expires_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"reason"?: string,"requested_by"?: string,"required_approvals"?: number,"status"?: string,"target_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"admin_change_votes": {
                  Row: {
                    "admin_id": string,"biometric_verified": boolean,"comment": string | null,"decision": string,"id": string,"pin_verified": boolean,"request_id": string,"voted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id": string,"biometric_verified": boolean,"comment"?: string | null,"decision": string,"id"?: string,"pin_verified": boolean,"request_id": string,"voted_at"?: string
                  }
                  Update: {
                    "admin_id"?: string,"biometric_verified"?: boolean,"comment"?: string | null,"decision"?: string,"id"?: string,"pin_verified"?: boolean,"request_id"?: string,"voted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_change_votes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "admin_change_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"app_features_config": {
                  Row: {
                    "chatbot_enabled": boolean,"coupon_max_hours": number,"coupon_percent": number,"coupon_valid_days": number,"id": number,"loyalty_matches": number,"retention_days": number,"retention_enabled": boolean,"retention_message": string,"streak_enabled": boolean,"streak_grace_days": number,"streak_mascot_name": string,"streak_reward_days": number,"streak_reward_tokens": number,"tokens_enabled": boolean,"updated_at": string,"xp_per_match": number,"xp_per_tournament": number,"xp_per_week_streak": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chatbot_enabled"?: boolean,"coupon_max_hours"?: number,"coupon_percent"?: number,"coupon_valid_days"?: number,"id"?: number,"loyalty_matches"?: number,"retention_days"?: number,"retention_enabled"?: boolean,"retention_message"?: string,"streak_enabled"?: boolean,"streak_grace_days"?: number,"streak_mascot_name"?: string,"streak_reward_days"?: number,"streak_reward_tokens"?: number,"tokens_enabled"?: boolean,"updated_at"?: string,"xp_per_match"?: number,"xp_per_tournament"?: number,"xp_per_week_streak"?: number
                  }
                  Update: {
                    "chatbot_enabled"?: boolean,"coupon_max_hours"?: number,"coupon_percent"?: number,"coupon_valid_days"?: number,"id"?: number,"loyalty_matches"?: number,"retention_days"?: number,"retention_enabled"?: boolean,"retention_message"?: string,"streak_enabled"?: boolean,"streak_grace_days"?: number,"streak_mascot_name"?: string,"streak_reward_days"?: number,"streak_reward_tokens"?: number,"tokens_enabled"?: boolean,"updated_at"?: string,"xp_per_match"?: number,"xp_per_tournament"?: number,"xp_per_week_streak"?: number
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": string | null,"created_at": string,"entity_id": string | null,"entity_table": string | null,"id": string,"ip_address": unknown,"new_data": Json | null,"old_data": Json | null,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_table"?: string | null,"id"?: string,"ip_address"?: unknown,"new_data"?: Json | null,"old_data"?: Json | null,"user_agent"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_table"?: string | null,"id"?: string,"ip_address"?: unknown,"new_data"?: Json | null,"old_data"?: Json | null,"user_agent"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"banners": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"image_url": string,"owner_id": string,"placement": string,"redirect_url": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"image_url": string,"owner_id"?: string,"placement"?: string,"redirect_url": string,"title"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"image_url"?: string,"owner_id"?: string,"placement"?: string,"redirect_url"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "banners_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "banners_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "advance_due": number,"advance_paid": number,"advance_percentage": number,"booking_date": string,"cancel_reason": string | null,"coupon_id": string | null,"created_at": string,"discount": number,"end_time": string,"field_id": string,"hold_expires_at": string | null,"id": string,"payment_proof_url": string | null,"player_id": string | null,"policy_accepted_at": string,"proof_rejection": string | null,"start_time": string,"status": string,"team_id": string | null,"total_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advance_due": number,"advance_paid"?: number,"advance_percentage": number,"booking_date": string,"cancel_reason"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"discount"?: number,"end_time": string,"field_id": string,"hold_expires_at"?: string | null,"id"?: string,"payment_proof_url"?: string | null,"player_id"?: string | null,"policy_accepted_at"?: string,"proof_rejection"?: string | null,"start_time": string,"status"?: string,"team_id"?: string | null,"total_price": number,"updated_at"?: string
                  }
                  Update: {
                    "advance_due"?: number,"advance_paid"?: number,"advance_percentage"?: number,"booking_date"?: string,"cancel_reason"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"discount"?: number,"end_time"?: string,"field_id"?: string,"hold_expires_at"?: string | null,"id"?: string,"payment_proof_url"?: string | null,"player_id"?: string | null,"policy_accepted_at"?: string,"proof_rejection"?: string | null,"start_time"?: string,"status"?: string,"team_id"?: string | null,"total_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_members": {
                  Row: {
                    "conversation_id": string,"last_read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"last_read_at"?: string,"user_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"last_read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_members_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "created_at": string,"direct_key": string | null,"field_id": string | null,"id": string,"kind": string,"last_message_at": string,"player_id": string | null,"team_id": string | null,"tournament_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"direct_key"?: string | null,"field_id"?: string | null,"id"?: string,"kind": string,"last_message_at"?: string,"player_id"?: string | null,"team_id"?: string | null,"tournament_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"direct_key"?: string | null,"field_id"?: string | null,"id"?: string,"kind"?: string,"last_message_at"?: string,"player_id"?: string | null,"team_id"?: string | null,"tournament_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: true
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"discount_percent": number,"expires_at": string,"id": string,"max_hours": number,"milestone": number,"player_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"discount_percent": number,"expires_at": string,"id"?: string,"max_hours"?: number,"milestone": number,"player_id": string,"status"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"discount_percent"?: number,"expires_at"?: string,"id"?: string,"max_hours"?: number,"milestone"?: number,"player_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupons_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_streaks": {
                  Row: {
                    "best": number,"current": number,"last_active": string,"rescued": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best"?: number,"current"?: number,"last_active": string,"rescued"?: boolean,"user_id": string
                  }
                  Update: {
                    "best"?: number,"current"?: number,"last_active"?: string,"rescued"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_streaks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_streaks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"favorite_fields": {
                  Row: {
                    "created_at": string,"field_id": string,"player_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"field_id": string,"player_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"field_id"?: string,"player_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorite_fields_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorite_fields_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorite_fields_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"field_hours": {
                  Row: {
                    "close_time": string,"field_id": string,"open_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "close_time": string,"field_id": string,"open_time": string,"weekday": number
                  }
                  Update: {
                    "close_time"?: string,"field_id"?: string,"open_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_hours_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    }
                  ]
                },"field_payment_info": {
                  Row: {
                    "field_id": string,"instructions": string
                  }
                  ComputedFields: never
                  Insert: {
                    "field_id": string,"instructions": string
                  }
                  Update: {
                    "field_id"?: string,"instructions"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_payment_info_field_id_fkey"
      columns: ["field_id"]
isOneToOne: true
      referencedRelation: "fields"
      referencedColumns: ["id"]
    }
                  ]
                },"field_rewards": {
                  Row: {
                    "active": boolean,"created_at": string,"field_id": string,"id": string,"kind": string,"name": string,"token_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"field_id": string,"id"?: string,"kind": string,"name": string,"token_cost": number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"field_id"?: string,"id"?: string,"kind"?: string,"name"?: string,"token_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_rewards_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    }
                  ]
                },"field_staff": {
                  Row: {
                    "created_at": string,"field_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"field_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"field_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_staff_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "field_staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "field_staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"field_verifications": {
                  Row: {
                    "document_path": string,"evidence_url": string,"field_id": string,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"submitted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "document_path": string,"evidence_url": string,"field_id": string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string
                  }
                  Update: {
                    "document_path"?: string,"evidence_url"?: string,"field_id"?: string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_verifications_field_id_fkey"
      columns: ["field_id"]
isOneToOne: true
      referencedRelation: "fields"
      referencedColumns: ["id"]
    }
                  ]
                },"fields": {
                  Row: {
                    "accepting_bookings": boolean,"accepts_coupons": boolean,"advance_percentage_override": number | null,"chatbot_enabled": boolean,"chatbot_inactive_days": number,"chatbot_message": string,"city": string,"created_at": string,"description": string,"id": string,"lat": number,"lng": number,"location": string,"name": string,"owner_id": string,"photos_json": NonNullable<Json>,"price_per_hour": number,"social_links_json": NonNullable<Json>,"sport": string,"status": string,"surface_type": string,"tokens_enabled": boolean,"tokens_per_match": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepting_bookings"?: boolean,"accepts_coupons"?: boolean,"advance_percentage_override"?: number | null,"chatbot_enabled"?: boolean,"chatbot_inactive_days"?: number,"chatbot_message"?: string,"city": string,"created_at"?: string,"description"?: string,"id"?: string,"lat": number,"lng": number,"location": string,"name": string,"owner_id": string,"photos_json"?: NonNullable<Json>,"price_per_hour": number,"social_links_json"?: NonNullable<Json>,"sport": string,"status"?: string,"surface_type": string,"tokens_enabled"?: boolean,"tokens_per_match"?: number,"updated_at"?: string
                  }
                  Update: {
                    "accepting_bookings"?: boolean,"accepts_coupons"?: boolean,"advance_percentage_override"?: number | null,"chatbot_enabled"?: boolean,"chatbot_inactive_days"?: number,"chatbot_message"?: string,"city"?: string,"created_at"?: string,"description"?: string,"id"?: string,"lat"?: number,"lng"?: number,"location"?: string,"name"?: string,"owner_id"?: string,"photos_json"?: NonNullable<Json>,"price_per_hour"?: number,"social_links_json"?: NonNullable<Json>,"sport"?: string,"status"?: string,"surface_type"?: string,"tokens_enabled"?: boolean,"tokens_per_match"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fields_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fields_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friendships": {
                  Row: {
                    "addressee_id": string,"created_at": string,"id": string,"requester_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addressee_id": string,"created_at"?: string,"id"?: string,"requester_id": string,"status"?: string
                  }
                  Update: {
                    "addressee_id"?: string,"created_at"?: string,"id"?: string,"requester_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendships_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string,"conversation_id": string,"created_at": string,"id": string,"image_path": string | null,"is_bot": boolean,"sender_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"conversation_id": string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"is_bot"?: boolean,"sender_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"is_bot"?: boolean,"sender_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"celebrate": boolean,"created_at": string,"id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"celebrate"?: boolean,"created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"celebrate"?: boolean,"created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"booking_id": string,"created_at": string,"currency": string,"id": string,"provider": string,"provider_ref": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id": string,"created_at"?: string,"currency"?: string,"id"?: string,"provider": string,"provider_ref": string,"status": string
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"provider"?: string,"provider_ref"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "booking_hold_minutes": number,"card_payments_enabled": boolean,"chatbot_addon_price_usd": number,"default_advance_percentage": number,"global_banners_enabled": boolean,"id": number,"membership_duration_days": number,"membership_price_usd": number,"safety_policy": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_hold_minutes"?: number,"card_payments_enabled"?: boolean,"chatbot_addon_price_usd"?: number,"default_advance_percentage"?: number,"global_banners_enabled"?: boolean,"id"?: number,"membership_duration_days"?: number,"membership_price_usd"?: number,"safety_policy"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "booking_hold_minutes"?: number,"card_payments_enabled"?: boolean,"chatbot_addon_price_usd"?: number,"default_advance_percentage"?: number,"global_banners_enabled"?: boolean,"id"?: number,"membership_duration_days"?: number,"membership_price_usd"?: number,"safety_policy"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"player_achievements": {
                  Row: {
                    "achievement_key": string,"player_id": string,"unlocked_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_key": string,"player_id": string,"unlocked_at"?: string
                  }
                  Update: {
                    "achievement_key"?: string,"player_id"?: string,"unlocked_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_achievements_achievement_key_fkey"
      columns: ["achievement_key"]
isOneToOne: false
      referencedRelation: "achievements"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "player_achievements_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "player_achievements_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "accent_color": string,"age": number | null,"allow_reminders": boolean,"avatar_url": string | null,"chatbot_addon_active": boolean,"created_at": string,"email_verified": boolean,"equipped_gear": (string)[],"full_name": string | null,"glory_title": string | null,"hide_external_banners": boolean,"id": string,"last_match_week": string | null,"last_seen_at": string | null,"level": number,"location": string | null,"manually_verified": boolean,"matches_played": number,"max_fields": number,"membership_active": boolean,"membership_expires_at": string | null,"onboarding_completed": boolean,"phone": string | null,"phone_verified": boolean,"role": Database["public"]['Enums']["user_role"],"share_activity": boolean,"sports": (string)[],"streak_count": number,"updated_at": string,"username": string | null,"xp_points": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string,"age"?: number | null,"allow_reminders"?: boolean,"avatar_url"?: string | null,"chatbot_addon_active"?: boolean,"created_at"?: string,"email_verified"?: boolean,"equipped_gear"?: (string)[],"full_name"?: string | null,"glory_title"?: string | null,"hide_external_banners"?: boolean,"id": string,"last_match_week"?: string | null,"last_seen_at"?: string | null,"level"?: number,"location"?: string | null,"manually_verified"?: boolean,"matches_played"?: number,"max_fields"?: number,"membership_active"?: boolean,"membership_expires_at"?: string | null,"onboarding_completed"?: boolean,"phone"?: string | null,"phone_verified"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"share_activity"?: boolean,"sports"?: (string)[],"streak_count"?: number,"updated_at"?: string,"username"?: string | null,"xp_points"?: number
                  }
                  Update: {
                    "accent_color"?: string,"age"?: number | null,"allow_reminders"?: boolean,"avatar_url"?: string | null,"chatbot_addon_active"?: boolean,"created_at"?: string,"email_verified"?: boolean,"equipped_gear"?: (string)[],"full_name"?: string | null,"glory_title"?: string | null,"hide_external_banners"?: boolean,"id"?: string,"last_match_week"?: string | null,"last_seen_at"?: string | null,"level"?: number,"location"?: string | null,"manually_verified"?: boolean,"matches_played"?: number,"max_fields"?: number,"membership_active"?: boolean,"membership_expires_at"?: string | null,"onboarding_completed"?: boolean,"phone"?: string | null,"phone_verified"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"share_activity"?: boolean,"sports"?: (string)[],"streak_count"?: number,"updated_at"?: string,"username"?: string | null,"xp_points"?: number
                  }
                  Relationships: [
                    
                  ]
                },"reward_redemptions": {
                  Row: {
                    "code": string,"created_at": string,"delivered_at": string | null,"field_id": string,"id": string,"player_id": string,"reward_name": string,"token_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"delivered_at"?: string | null,"field_id": string,"id"?: string,"player_id": string,"reward_name": string,"token_cost": number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"delivered_at"?: string | null,"field_id"?: string,"id"?: string,"player_id"?: string,"reward_name"?: string,"token_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_redemptions_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_redemptions_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_redemptions_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reward_tokens": {
                  Row: {
                    "amount": number,"created_at": string,"field_id": string | null,"id": string,"player_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"field_id"?: string | null,"id"?: string,"player_id": string,"reason": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"field_id"?: string | null,"id"?: string,"player_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_tokens_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_tokens_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_tokens_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "joined_at": string,"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "joined_at"?: string,"team_id": string,"user_id": string
                  }
                  Update: {
                    "joined_at"?: string,"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "captain_id": string | null,"created_at": string,"crest_url": string | null,"id": string,"invite_code": string,"last_match_week": string | null,"matches_played": number,"name": string,"sport": string,"streak_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "captain_id"?: string | null,"created_at"?: string,"crest_url"?: string | null,"id"?: string,"invite_code"?: string,"last_match_week"?: string | null,"matches_played"?: number,"name": string,"sport": string,"streak_count"?: number
                  }
                  Update: {
                    "captain_id"?: string | null,"created_at"?: string,"crest_url"?: string | null,"id"?: string,"invite_code"?: string,"last_match_week"?: string | null,"matches_played"?: number,"name"?: string,"sport"?: string,"streak_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_captain_id_fkey"
      columns: ["captain_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_captain_id_fkey"
      columns: ["captain_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tournament_matches": {
                  Row: {
                    "away_score": number | null,"away_team_id": string | null,"home_score": number | null,"home_team_id": string | null,"id": string,"played_at": string | null,"position": number,"round": number,"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "away_score"?: number | null,"away_team_id"?: string | null,"home_score"?: number | null,"home_team_id"?: string | null,"id"?: string,"played_at"?: string | null,"position": number,"round": number,"tournament_id": string
                  }
                  Update: {
                    "away_score"?: number | null,"away_team_id"?: string | null,"home_score"?: number | null,"home_team_id"?: string | null,"id"?: string,"played_at"?: string | null,"position"?: number,"round"?: number,"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournament_matches_away_team_id_fkey"
      columns: ["away_team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournament_matches_home_team_id_fkey"
      columns: ["home_team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournament_matches_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"tournament_teams": {
                  Row: {
                    "paid": boolean,"registered_at": string,"team_id": string,"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "paid"?: boolean,"registered_at"?: string,"team_id": string,"tournament_id": string
                  }
                  Update: {
                    "paid"?: boolean,"registered_at"?: string,"team_id"?: string,"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournament_teams_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournament_teams_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"tournaments": {
                  Row: {
                    "champion_team_id": string | null,"created_at": string,"description": string,"end_date": string,"entry_fee": number,"field_id": string | null,"format": string,"id": string,"max_teams": number,"name": string,"organizer_id": string,"prize": string,"sport": string,"start_date": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "champion_team_id"?: string | null,"created_at"?: string,"description"?: string,"end_date": string,"entry_fee"?: number,"field_id"?: string | null,"format": string,"id"?: string,"max_teams": number,"name": string,"organizer_id": string,"prize"?: string,"sport": string,"start_date": string,"status"?: string
                  }
                  Update: {
                    "champion_team_id"?: string | null,"created_at"?: string,"description"?: string,"end_date"?: string,"entry_fee"?: number,"field_id"?: string | null,"format"?: string,"id"?: string,"max_teams"?: number,"name"?: string,"organizer_id"?: string,"prize"?: string,"sport"?: string,"start_date"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournaments_champion_team_id_fkey"
      columns: ["champion_team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournaments_field_id_fkey"
      columns: ["field_id"]
isOneToOne: false
      referencedRelation: "fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournaments_organizer_id_fkey"
      columns: ["organizer_id"]
isOneToOne: false
      referencedRelation: "player_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournaments_organizer_id_fkey"
      columns: ["organizer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "player_cards": {
                  Row: {
                    "accent_color": string,"avatar_url": string | null,"full_name": string | null,"glory_title": string | null,"id": string,"level": number,"matches_played": number,"streak_count": number,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "accent_color"?: string | null,"avatar_url"?: string | null,"full_name"?: string | null,"glory_title"?: string | null,"id"?: string | null,"level"?: number | null,"matches_played"?: number | null,"streak_count"?: number | null,"username"?: string | null
                         }
                        Update: {
                           "accent_color"?: string | null,"avatar_url"?: string | null,"full_name"?: string | null,"glory_title"?: string | null,"id"?: string | null,"level"?: number | null,"matches_played"?: number | null,"streak_count"?: number | null,"username"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_field_staff":
{ Args: { "p_field": string,"p_username": string }; Returns: undefined
                           },
"add_team_member":
{ Args: { "p_team": string,"p_user": string }; Returns: undefined
                           },
"admin_anomalies":
{ Args: { "p_days"?: number }; Returns: {
              "detail": string,"events": number,"kind": string,"last_at": string,"severity": string,"title": string
            }[]
                           },
"admin_booking_report":
{ Args: { "p_from"?: string,"p_to"?: string }; Returns: Json
                           },
"admin_cancel_request":
{ Args: { "p_request": string }; Returns: undefined
                           },
"admin_lock":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"admin_metrics":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_pending_changes":
{ Args: Record<PropertyKey, never>; Returns: {
              "action_type": string,"approvals": number,"expires_at": string,"i_voted": boolean,"id": string,"payload": Json,"reason": string,"requested_by_name": string,"required": number,"target_name": string
            }[]
                           },
"admin_request_change":
{ Args: { "p_action": string,"p_payload": Json,"p_pin": string,"p_reason": string,"p_target": string }; Returns: string
                           },
"admin_review_field":
{ Args: { "p_field": string,"p_reason"?: string,"p_status": string }; Returns: undefined
                           },
"admin_search_users":
{ Args: { "p_query"?: string }; Returns: {
              "chatbot_addon_active": boolean,"email": string,"email_verified": boolean,"full_name": string,"id": string,"manually_verified": boolean,"matches_played": number,"max_fields": number,"membership_active": boolean,"membership_expires_at": string,"phone": string,"phone_verified": boolean,"role": Database["public"]['Enums']["user_role"],"username": string
            }[]
                           },
"admin_set_membership":
{ Args: { "active": boolean,"target_user": string,"with_chatbot"?: boolean }; Returns: undefined
                           },
"admin_set_role":
{ Args: { "new_role": Database["public"]['Enums']["user_role"],"target_user": string }; Returns: undefined
                           },
"admin_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_unlock":
{ Args: { "p_pin": string,"p_simulate_biometrics"?: boolean }; Returns: Json
                           },
"admin_update_user":
{ Args: { "p_chatbot"?: boolean,"p_manually_verified"?: boolean,"p_max_fields"?: number,"target_user": string }; Returns: undefined
                           },
"admin_vote":
{ Args: { "p_comment"?: string,"p_decision": string,"p_pin": string,"p_request": string }; Returns: string
                           },
"cancel_booking":
{ Args: { "p_booking": string,"p_reason"?: string }; Returns: undefined
                           },
"cancel_tournament":
{ Args: { "p_tournament": string }; Returns: undefined
                           },
"complete_booking":
{ Args: { "p_booking": string }; Returns: undefined
                           },
"confirm_card_payment":
{ Args: { "p_amount": number,"p_booking": string,"p_currency": string,"p_provider": string,"p_ref": string }; Returns: string
                           },
"create_booking":
{ Args: { "p_accept_policy"?: boolean,"p_coupon"?: string,"p_date": string,"p_end": string,"p_field": string,"p_start": string,"p_team"?: string }; Returns: string
                           },
"create_team":
{ Args: { "p_crest_url"?: string,"p_members"?: (string)[],"p_name": string,"p_sport": string }; Returns: string
                           },
"create_tournament":
{ Args: { "p": Json }; Returns: string
                           },
"daily_check_in":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"deliver_redemption":
{ Args: { "p_id": string }; Returns: undefined
                           },
"discover_fields":
{ Args: { "p_favorites"?: boolean,"p_lat"?: number,"p_lng"?: number,"p_query"?: string,"p_sport"?: string }; Returns: {
              "city": string,"distance_km": number,"featured": boolean,"id": string,"is_favorite": boolean,"lat": number,"lng": number,"location": string,"name": string,"photos_json": Json,"price_per_hour": number,"social_links_json": Json,"sport": string,"surface_type": string
            }[]
                           },
"equip_gear":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"field_busy_slots":
{ Args: { "p_date": string,"p_field": string }; Returns: {
              "end_time": string,"start_time": string
            }[]
                           },
"field_metrics":
{ Args: { "p_field": string }; Returns: Json
                           },
"flash_begin":
{ Args: { "p_mode": string }; Returns: Json
                           },
"flash_search":
{ Args: { "p_amenities"?: (string)[],"p_cheapest"?: boolean,"p_date"?: string,"p_lat"?: number,"p_lng"?: number,"p_max_price"?: number,"p_minutes"?: number,"p_sport"?: string,"p_text"?: string,"p_time"?: string }; Returns: {
              "city": string,"day": string,"distance_km": number,"free_at_time": boolean,"free_times": (string)[],"id": string,"location": string,"minutes": number,"name": string,"photo": string,"price_per_hour": number,"sport": string,"surface_type": string
            }[]
                           },
"heartbeat":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"join_team":
{ Args: { "p_code": string }; Returns: string
                           },
"join_tournament":
{ Args: { "p_team": string,"p_tournament": string }; Returns: undefined
                           },
"leave_tournament":
{ Args: { "p_team": string,"p_tournament": string }; Returns: undefined
                           },
"mark_conversation_read":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"my_conversations":
{ Args: Record<PropertyKey, never>; Returns: {
              "field_id": string,"id": string,"image_url": string,"kind": string,"last_message": string,"last_message_at": string,"other_user_id": string,"team_id": string,"title": string,"tournament_id": string,"unread": number
            }[]
                           },
"my_friends":
{ Args: Record<PropertyKey, never>; Returns: {
              "accent_color": string,"avatar_url": string,"friendship_id": string,"full_name": string,"id": string,"incoming": boolean,"level": number,"online": boolean,"playing_at": string,"status": string,"username": string
            }[]
                           },
"my_gear":
{ Args: Record<PropertyKey, never>; Returns: {
              "badge": string,"hint": string,"id": string,"label": string,"unlocked": boolean
            }[]
                           },
"my_token_balances":
{ Args: Record<PropertyKey, never>; Returns: {
              "balance": number,"field_id": string,"field_name": string
            }[]
                           },
"open_direct_chat":
{ Args: { "p_user": string }; Returns: string
                           },
"open_field_chat":
{ Args: { "p_field": string,"p_player"?: string }; Returns: string
                           },
"open_support_chat":
{ Args: { "p_first_message"?: string }; Returns: string
                           },
"record_match_result":
{ Args: { "p_away": number,"p_home": number,"p_match": string }; Returns: undefined
                           },
"redeem_reward":
{ Args: { "p_reward": string }; Returns: string
                           },
"register_field":
{ Args: { "p_document_path": string,"p_evidence_url": string,"p_field": Json,"p_payment_instructions": string }; Returns: string
                           },
"remove_team_member":
{ Args: { "p_team": string,"p_user": string }; Returns: undefined
                           },
"reset_team_invite":
{ Args: { "p_team": string }; Returns: undefined
                           },
"respond_friend_request":
{ Args: { "p_accept": boolean,"p_id": string }; Returns: undefined
                           },
"resubmit_field":
{ Args: { "p_document_path": string,"p_evidence_url": string,"p_field": string }; Returns: undefined
                           },
"review_payment_proof":
{ Args: { "p_accept": boolean,"p_booking": string,"p_reason"?: string }; Returns: undefined
                           },
"save_player_setup":
{ Args: { "p_age"?: number,"p_location"?: string,"p_sports": (string)[] }; Returns: undefined
                           },
"search_players":
{ Args: { "p_query": string }; Returns: {
              "accent_color": string,
"avatar_url": string | null,
"full_name": string | null,
"glory_title": string | null,
"id": string,
"level": number,
"matches_played": number,
"streak_count": number,
"username": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "player_cards"
        isOneToOne: false
        isSetofReturn: true
      } },
"send_friend_request":
{ Args: { "p_user": string }; Returns: undefined
                           },
"send_message":
{ Args: { "p_body"?: string,"p_conversation": string,"p_image_path"?: string }; Returns: string
                           },
"set_glory_title":
{ Args: { "p_title": string }; Returns: undefined
                           },
"set_profile_color":
{ Args: { "p_color": string }; Returns: undefined
                           },
"set_tournament_payment":
{ Args: { "p_paid": boolean,"p_team": string,"p_tournament": string }; Returns: undefined
                           },
"start_tournament":
{ Args: { "p_tournament": string }; Returns: undefined
                           },
"submit_payment_proof":
{ Args: { "p_booking": string,"p_path": string }; Returns: undefined
                           },
"team_history":
{ Args: { "p_team": string }; Returns: {
              "booking_date": string,"field_name": string,"id": string,"start_time": string,"status": string
            }[]
                           },
"team_invite_code":
{ Args: { "p_team": string }; Returns: string
                           },
"visible_banners":
{ Args: { "p_field"?: string,"p_placement": string }; Returns: {
              "id": string,"image_url": string,"redirect_url": string,"title": string
            }[]
                           }
          }
          Enums: {
            "user_role": "admin"|"owner"|"player"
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
            "user_role": ["admin", "owner", "player"]
          }
        }
} as const
