// Generated from the Supabase project (studio-booking) on 2026-12-15.
// Regenerate with: npx supabase gen types typescript --project-id mvkwmutuwdlaefspuguq > lib/database.types.ts
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type BookingStatus = Database["public"]["Enums"]["booking_status"]
type Provider = Database["public"]["Enums"]["payment_provider"]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      addons: {
        Row: { id: string; is_active: boolean; name: string; per_hour: boolean; price_minor: number; studio_id: string }
        Insert: { id?: string; is_active?: boolean; name: string; per_hour?: boolean; price_minor: number; studio_id: string }
        Update: { id?: string; is_active?: boolean; name?: string; per_hour?: boolean; price_minor?: number; studio_id?: string }
        Relationships: []
      }
      blocked_slots: {
        Row: { created_at: string; created_by: string | null; during: string; id: string; reason: string | null; room_id: string | null; studio_id: string }
        Insert: { created_at?: string; created_by?: string | null; during: string; id?: string; reason?: string | null; room_id?: string | null; studio_id: string }
        Update: { created_at?: string; created_by?: string | null; during?: string; id?: string; reason?: string | null; room_id?: string | null; studio_id?: string }
        Relationships: []
      }
      booking_events: {
        Row: { actor: string; booking_id: string; created_at: string; from_status: BookingStatus | null; id: number; studio_id: string; to_status: BookingStatus }
        Insert: { actor: string; booking_id: string; created_at?: string; from_status?: BookingStatus | null; studio_id: string; to_status: BookingStatus }
        Update: { actor?: string; booking_id?: string; created_at?: string; from_status?: BookingStatus | null; studio_id?: string; to_status?: BookingStatus }
        Relationships: []
      }
      bookings: {
        Row: {
          cancel_reason: string | null; cancelled_at: string | null; confirmed_at: string | null; created_at: string
          created_by: string | null; currency: string; deposit_minor: number; during: string; guest_email: string | null
          guest_name: string; guest_note: string | null; guest_phone: string | null; hold_expires_at: string | null; id: string
          occupied: string; offering_id: string | null; price_snapshot: Json; reference: string; refund_rule_snapshot: Json
          reminder_sent_at: string | null; reminder_2h_sent_at: string | null; expiry_notified_at: string | null; expiry_notify_attempts: number; request_expires_at: string | null; room_id: string; source: string
          status: BookingStatus; studio_id: string; total_minor: number
        }
        Insert: {
          cancel_reason?: string | null; cancelled_at?: string | null; confirmed_at?: string | null; created_at?: string
          created_by?: string | null; currency: string; deposit_minor: number; during: string; guest_email?: string | null
          guest_name: string; guest_note?: string | null; guest_phone?: string | null; hold_expires_at?: string | null; id?: string
          occupied?: string; offering_id?: string | null; price_snapshot: Json; reference?: string; refund_rule_snapshot: Json
          reminder_sent_at?: string | null; reminder_2h_sent_at?: string | null; expiry_notified_at?: string | null; expiry_notify_attempts?: number; request_expires_at?: string | null; room_id: string; source?: string
          status: BookingStatus; studio_id: string; total_minor: number
        }
        Update: Partial<Database["public"]["Tables"]["bookings"]["Insert"]>
        Relationships: []
      }
      email_log: {
        Row: { booking_id: string | null; created_at: string; id: string; kind: string; resend_id: string | null; studio_id: string; to_email: string }
        Insert: { booking_id?: string | null; created_at?: string; id?: string; kind: string; resend_id?: string | null; studio_id: string; to_email: string }
        Update: { booking_id?: string | null; created_at?: string; id?: string; kind?: string; resend_id?: string | null; studio_id?: string; to_email?: string }
        Relationships: []
      }
      lookup_codes: {
        Row: { attempts: number; code_hash: string; consumed_at: string | null; created_at: string; expires_at: string; id: string; phone: string; session_expires_at: string | null; session_hash: string | null; studio_id: string }
        Insert: { attempts?: number; code_hash: string; consumed_at?: string | null; created_at?: string; expires_at: string; id?: string; phone: string; session_expires_at?: string | null; session_hash?: string | null; studio_id: string }
        Update: { attempts?: number; code_hash?: string; consumed_at?: string | null; created_at?: string; expires_at?: string; id?: string; phone?: string; session_expires_at?: string | null; session_hash?: string | null; studio_id?: string }
        Relationships: []
      }
      offerings: {
        Row: {
          description: string | null; duration_minutes: number | null; id: string; is_active: boolean
          kind: Database["public"]["Enums"]["pricing_kind"]; max_minutes: number | null; min_minutes: number | null
          name: string; price_minor: number; room_id: string | null; sort: number; studio_id: string
        }
        Insert: {
          description?: string | null; duration_minutes?: number | null; id?: string; is_active?: boolean
          kind: Database["public"]["Enums"]["pricing_kind"]; max_minutes?: number | null; min_minutes?: number | null
          name: string; price_minor: number; room_id?: string | null; sort?: number; studio_id: string
        }
        Update: Partial<Database["public"]["Tables"]["offerings"]["Insert"]>
        Relationships: []
      }
      opening_hours: {
        Row: { end_minute: number; id: string; room_id: string | null; start_minute: number; studio_id: string; weekday: number }
        Insert: { end_minute: number; id?: string; room_id?: string | null; start_minute: number; studio_id: string; weekday: number }
        Update: { end_minute?: number; id?: string; room_id?: string | null; start_minute?: number; studio_id?: string; weekday?: number }
        Relationships: []
      }
      payment_accounts: {
        Row: {
          charges_enabled: boolean; cinetpay_secrets_id: string | null; cinetpay_site_id: string | null; created_at: string
          details_submitted: boolean; hold_minutes: number | null; id: string; last_checked_at: string | null
          manual_instructions: Json | null; provider: Provider; stripe_account_id: string | null; stripe_livemode: boolean | null; studio_id: string
        }
        Insert: {
          charges_enabled?: boolean; cinetpay_secrets_id?: string | null; cinetpay_site_id?: string | null; created_at?: string
          details_submitted?: boolean; hold_minutes?: number | null; id?: string; last_checked_at?: string | null
          manual_instructions?: Json | null; provider: Provider; stripe_account_id?: string | null; stripe_livemode?: boolean | null; studio_id: string
        }
        Update: Partial<Database["public"]["Tables"]["payment_accounts"]["Insert"]>
        Relationships: []
      }
      payments: {
        Row: {
          amount_minor: number; booking_id: string; checkout_closed_at: string | null; created_at: string; currency: string; id: string; method: string | null
          payer_phone: string | null; provider: Provider; provider_payment_id: string | null; provider_ref: string
          status: Database["public"]["Enums"]["payment_status"]; studio_id: string; succeeded_at: string | null
        }
        Insert: {
          amount_minor: number; booking_id: string; checkout_closed_at?: string | null; created_at?: string; currency: string; id?: string; method?: string | null
          payer_phone?: string | null; provider: Provider; provider_payment_id?: string | null; provider_ref: string
          status?: Database["public"]["Enums"]["payment_status"]; studio_id: string; succeeded_at?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["payments"]["Insert"]>
        Relationships: []
      }
      admin_log: {
        Row: { action: string; admin_id: string | null; created_at: string; detail: string | null; id: string; studio_id: string | null }
        Insert: { action: string; admin_id?: string | null; created_at?: string; detail?: string | null; id?: string; studio_id?: string | null }
        Update: Partial<Database["public"]["Tables"]["admin_log"]["Insert"]>
        Relationships: []
      }
      platform_admins: {
        Row: { code_confirmed_at: string | null; code_factor_id: string | null; user_id: string }
        Insert: { code_confirmed_at?: string | null; code_factor_id?: string | null; user_id: string }
        Update: { code_confirmed_at?: string | null; code_factor_id?: string | null; user_id?: string }
        Relationships: []
      }
      refunds: {
        Row: {
          admin_alerted_at: string | null; amount_minor: number; attempts: number; booking_id: string; created_at: string; handled_at: string | null
          handled_by: string | null; id: string; last_error: string | null; manual_reference: string | null
          payment_id: string; provider_refund_id: string | null; reason: string
          status: Database["public"]["Enums"]["refund_status"]; studio_alerted_at: string | null; studio_id: string
        }
        Insert: {
          admin_alerted_at?: string | null; amount_minor: number; attempts?: number; booking_id: string; created_at?: string; handled_at?: string | null
          handled_by?: string | null; id?: string; last_error?: string | null; manual_reference?: string | null
          payment_id: string; provider_refund_id?: string | null; reason: string
          status?: Database["public"]["Enums"]["refund_status"]; studio_alerted_at?: string | null; studio_id: string
        }
        Update: Partial<Database["public"]["Tables"]["refunds"]["Insert"]>
        Relationships: []
      }
      rooms: {
        Row: { created_at: string; description: string | null; id: string; is_active: boolean; name: string; photo_path: string | null; sort: number; studio_id: string }
        Insert: { created_at?: string; description?: string | null; id?: string; is_active?: boolean; name: string; photo_path?: string | null; sort?: number; studio_id: string }
        Update: { created_at?: string; description?: string | null; id?: string; is_active?: boolean; name?: string; photo_path?: string | null; sort?: number; studio_id?: string }
        Relationships: []
      }
      contact_requests: {
        Row: { created_at: string; id: string }
        Insert: { created_at?: string; id?: string }
        Update: Partial<Database["public"]["Tables"]["contact_requests"]["Insert"]>
        Relationships: []
      }
      signup_codes: {
        Row: {
          claimed_by: string | null; code: string; created_at: string; expires_at: string; id: string
          note: string | null; sends: number; studio_id: string | null
        }
        Insert: {
          claimed_by?: string | null; code: string; created_at?: string; expires_at?: string; id?: string
          note?: string | null; sends?: number; studio_id?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["signup_codes"]["Insert"]>
        Relationships: []
      }
      invitations: {
        Row: {
          accepted_at: string | null; accepted_by: string | null; created_at: string; created_by: string | null
          email: string; expires_at: string; id: string; kind: string
          role: Database["public"]["Enums"]["member_role"] | null; signup_code_id: string | null
          studio_id: string | null; token_hash: string
        }
        Insert: {
          accepted_at?: string | null; accepted_by?: string | null; created_at?: string; created_by?: string | null
          email: string; expires_at: string; id?: string; kind: string
          role?: Database["public"]["Enums"]["member_role"] | null; signup_code_id?: string | null
          studio_id?: string | null; token_hash: string
        }
        Update: Partial<Database["public"]["Tables"]["invitations"]["Insert"]>
        Relationships: [
          { foreignKeyName: "invitations_studio_id_fkey"; columns: ["studio_id"]; isOneToOne: false; referencedRelation: "studios"; referencedColumns: ["id"] },
          { foreignKeyName: "invitations_signup_code_id_fkey"; columns: ["signup_code_id"]; isOneToOne: false; referencedRelation: "signup_codes"; referencedColumns: ["id"] },
        ]
      }
      studio_domains: {
        Row: { created_at: string; hostname: string; studio_id: string; verified_at: string | null }
        Insert: { created_at?: string; hostname: string; studio_id: string; verified_at?: string | null }
        Update: { created_at?: string; hostname?: string; studio_id?: string; verified_at?: string | null }
        Relationships: [
          { foreignKeyName: "studio_domains_studio_id_fkey"; columns: ["studio_id"]; isOneToOne: false; referencedRelation: "studios"; referencedColumns: ["id"] },
        ]
      }
      studio_members: {
        Row: { created_at: string; ics_token: string; role: Database["public"]["Enums"]["member_role"]; studio_id: string; user_id: string }
        Insert: { created_at?: string; ics_token?: string; role: Database["public"]["Enums"]["member_role"]; studio_id: string; user_id: string }
        Update: { created_at?: string; ics_token?: string; role?: Database["public"]["Enums"]["member_role"]; studio_id?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "studio_members_studio_id_fkey"; columns: ["studio_id"]; isOneToOne: false; referencedRelation: "studios"; referencedColumns: ["id"] },
        ]
      }
      studios: {
        Row: {
          accent_color: string; address: string | null; booking_mode: Database["public"]["Enums"]["booking_mode"]
          buffer_minutes: number; contact_email: string | null; contact_phone: string | null; country: string
          cover_path: string | null; tagline: string | null; gallery_paths: string[]
          created_at: string; currency: string; deposit_percent: number; done_for_you: boolean; hold_minutes: number
          horizon_days: number; id: string; lead_time_minutes: number; locale: string; logo_path: string | null
          name: string; onboarding_step: string; primary_color: string; brand_color_2: string | null; brand_angle: number; refund_rule: Json; request_expiry_hours: number
          slot_step_minutes: number; slug: string; status: Database["public"]["Enums"]["studio_status"]
          timezone: string; went_live_at: string | null; digest_sent_on: string | null
          onboarding_step_at: string | null; onboarding_reminders: number
          legal_name: string | null; legal_form: string | null; legal_number: string | null; legal_address: string | null; legal_director: string | null
        }
        Insert: {
          accent_color?: string; address?: string | null; booking_mode?: Database["public"]["Enums"]["booking_mode"]
          buffer_minutes?: number; contact_email?: string | null; contact_phone?: string | null; country: string
          cover_path?: string | null; tagline?: string | null; gallery_paths?: string[]
          created_at?: string; currency: string; deposit_percent?: number; done_for_you?: boolean; hold_minutes?: number
          horizon_days?: number; id?: string; lead_time_minutes?: number; locale?: string; logo_path?: string | null
          name: string; onboarding_step?: string; primary_color?: string; brand_color_2?: string | null; brand_angle?: number; refund_rule?: Json; request_expiry_hours?: number
          slot_step_minutes?: number; slug: string; status?: Database["public"]["Enums"]["studio_status"]
          timezone: string; went_live_at?: string | null; digest_sent_on?: string | null
          onboarding_step_at?: string | null; onboarding_reminders?: number
          legal_name?: string | null; legal_form?: string | null; legal_number?: string | null; legal_address?: string | null; legal_director?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["studios"]["Insert"]>
        Relationships: []
      }
      subscription_payments: {
        Row: {
          amount_minor: number; created_at: string; currency: string; id: string; method: string; months: number | null
          paid_until: string; recorded_by: string | null; reference: string | null; stripe_invoice_id: string | null; studio_id: string
        }
        Insert: {
          amount_minor: number; created_at?: string; currency: string; id?: string; method: string; months?: number | null
          paid_until: string; recorded_by?: string | null; reference?: string | null; stripe_invoice_id?: string | null; studio_id: string
        }
        Update: Partial<Database["public"]["Tables"]["subscription_payments"]["Insert"]>
        Relationships: []
      }
      subscriptions: {
        Row: {
          auto_suspended_at: string | null; current_period_end: string | null; price_minor: number | null
          reminder_at: string | null; reminder_for: string | null; reminder_stage: number
          setup_fee_minor: number | null; setup_fee_paid_at: string | null; stripe_checkout_id: string | null
          stripe_customer_id: string | null; stripe_livemode: boolean | null; stripe_subscription_id: string | null
          studio_id: string; updated_at: string
        }
        Insert: {
          auto_suspended_at?: string | null; current_period_end?: string | null; price_minor?: number | null
          reminder_at?: string | null; reminder_for?: string | null; reminder_stage?: number
          setup_fee_minor?: number | null; setup_fee_paid_at?: string | null; stripe_checkout_id?: string | null
          stripe_customer_id?: string | null; stripe_livemode?: boolean | null; stripe_subscription_id?: string | null
          studio_id: string; updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["subscriptions"]["Insert"]>
        Relationships: []
      }
      webhook_events: {
        Row: { error: string | null; event_id: string; payload: Json; processed_at: string | null; provider: Provider; received_at: string }
        Insert: { error?: string | null; event_id: string; payload: Json; processed_at?: string | null; provider: Provider; received_at?: string }
        Update: { error?: string | null; event_id?: string; payload?: Json; processed_at?: string | null; provider?: Provider; received_at?: string }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      apply_payment_success: {
        Args: { p_method: string; p_payer_phone: string | null; p_payment: string; p_provider_payment_id: string }
        Returns: string
      }
      busy_ranges: {
        Args: { p_from: string; p_studio: string; p_to: string }
        Returns: { busy: string; room_id: string }[]
      }
      approve_request: { Args: { p_booking: string }; Returns: string }
      cancel_booking_by_client: { Args: { p_booking: string; p_studio: string; p_phone: string }; Returns: string }
      verify_lookup_code: { Args: { p_lookup: string; p_code_hash: string; p_session_hash: string }; Returns: string }
      forget_guest: { Args: { p_studio: string; p_phone: string }; Returns: string }
      issue_lookup_code: { Args: { p_id: string; p_studio: string; p_phone: string; p_hash: string; p_expires: string }; Returns: boolean }
      cancel_booking_by_studio: { Args: { p_booking: string; p_reason: string | null }; Returns: string }
      decline_request: { Args: { p_booking: string; p_reason: string | null }; Returns: string }
      confirm_manual_deposit: { Args: { p_booking: string; p_method: string; p_reference: string | null }; Returns: string }
      is_member: { Args: { p_studio: string }; Returns: boolean }
      is_owner: { Args: { p_studio: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_refund_done: { Args: { p_reference: string | null; p_refund: string }; Returns: undefined }
      release_manual_hold: { Args: { p_booking: string }; Returns: undefined }
      set_manual_payment_account: { Args: { p_hold_minutes: number; p_instructions: Json; p_studio: string }; Returns: undefined }
      begin_signup: { Args: { p_code: string; p_email: string; p_token_hash: string }; Returns: string }
      accept_invitation: { Args: { p_token_hash: string; p_user: string }; Returns: Json }
      claim_signup_code: { Args: { p_code: string }; Returns: undefined }
      create_studio: {
        Args: {
          p_address: string | null; p_contact_email: string | null; p_contact_phone: string | null
          p_country: string; p_name: string; p_slug: string
        }
        Returns: string
      }
      set_opening_hours: { Args: { p_hours: Json; p_studio: string }; Returns: undefined }
      studio_team: {
        Args: { p_studio: string }
        Returns: { created_at: string; email: string; role: Database["public"]["Enums"]["member_role"]; user_id: string }[]
      }
      studio_is_live: { Args: { p_studio: string }; Returns: boolean }
      studio_is_public: { Args: { p_studio: string }; Returns: boolean }
      admin_code_confirmed: { Args: Record<PropertyKey, never>; Returns: undefined }
      admin_code_date: { Args: Record<PropertyKey, never>; Returns: string | null }
      admin_state: { Args: Record<PropertyKey, never>; Returns: string }
      admin_studios: {
        Args: Record<PropertyKey, never>
        Returns: {
          contact_email: string | null; country: string; created_at: string; done_for_you: boolean; id: string
          last_booking_at: string | null; name: string; onboarding_step: string; onboarding_step_at: string | null
          overdue_refunds: number; owner_emails: string[]; slug: string
          status: Database["public"]["Enums"]["studio_status"]; upcoming: number; went_live_at: string | null
        }[]
      }
      admin_log_entries: {
        Args: { p_studio: string }
        Returns: { action: string; admin_email: string | null; created_at: string; detail: string | null }[]
      }
      admin_codes: {
        Args: Record<PropertyKey, never>
        Returns: { claimed: boolean; code: string; created_at: string; expires_at: string; id: string; note: string | null; studio_slug: string | null }[]
      }
      admin_note_visit: { Args: { p_studio: string }; Returns: undefined }
      admin_suspend_studio: { Args: { p_reason: string; p_studio: string }; Returns: undefined }
      admin_mark_paid: {
        Args: { p_studio: string; p_due: string; p_months: number; p_method: string; p_reference: string | null }; Returns: string
      }
      admin_add_domain: { Args: { p_studio: string; p_hostname: string }; Returns: undefined }
      admin_remove_domain: { Args: { p_studio: string; p_hostname: string }; Returns: undefined }
      admin_reopen_studio: { Args: { p_studio: string }; Returns: undefined }
      admin_set_subscription: { Args: { p_studio: string; p_price_minor: number | null; p_due: string | null }; Returns: string }
      billing_card_sync: {
        Args: {
          p_studio: string; p_customer: string | null; p_subscription: string | null; p_livemode: boolean
          p_paid_until: string | null; p_payments: Json
        }
        Returns: string
      }
      billing_suspend: { Args: { p_studio: string; p_due: string }; Returns: boolean }
      billing_try_reopen: { Args: { p_studio: string }; Returns: string }
      admin_create_code: { Args: { p_note: string }; Returns: string }
      admin_cancel_code: { Args: { p_code: string }; Returns: undefined }
      regenerate_ics_token: { Args: { p_studio: string }; Returns: string }
      due_reminder_candidates: {
        Args: { p_now: string; p_limit: number }
        Returns: { id: string; studio_id: string; during: string; created_at: string; confirmed_at: string | null; reminder_sent_at: string | null; reminder_2h_sent_at: string | null }[]
      }
    }
    Enums: {
      booking_mode: "request" | "instant"
      booking_status:
        | "hold" | "pending_approval" | "confirmed" | "declined" | "expired"
        | "cancelled_by_client" | "cancelled_by_studio" | "completed"
      member_role: "owner" | "staff"
      payment_provider: "stripe" | "cinetpay" | "manual"
      payment_status: "pending" | "succeeded" | "failed" | "expired"
      pricing_kind: "hourly" | "block" | "service"
      refund_status: "pending" | "processing" | "succeeded" | "failed" | "manual_required" | "manual_done"
      studio_status: "draft" | "live" | "suspended"
    }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"]
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"]
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T]
