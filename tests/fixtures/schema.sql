create schema auth;
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema public, auth to anon, authenticated, service_role;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now());
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text);
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create table public."members" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"member_id" text not null,
"user_id" uuid,
"first_name" text,
"last_name" text,
"full_name" text not null,
"email" text not null,
"phone" text,
"address" text,
"occupation" text,
"date_of_birth" date,
"password_hash" text,
"password_changed" boolean default false,
"login_attempts" integer default 0,
"locked_until" timestamp with time zone,
"last_login" timestamp with time zone,
"bank_account_number" text,
"bank_account_name" text,
"bank_code" text,
"virtual_account_number" text,
"virtual_account_bank" text,
"virtual_account_name" text,
"status" text default 'pending'::text not null,
"join_date" timestamp with time zone,
"date_joined" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"approved_at" timestamp with time zone,
"approved_by" text,
"paystack_account_number" text,
"paystack_bank_name" text,
"paystack_customer_code" text,
"bank_name" text,
"employer" text,
"monthly_income" numeric(15,2),
"next_of_kin_name" text,
"next_of_kin_phone" text,
"next_of_kin_relationship" text,
"temporary_password" text
);
create table public."cooperative_wallets" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"balance" numeric(15,2) default 0,
"total_loans_disbursed" numeric(15,2) default 0,
"total_repayments_received" numeric(15,2) default 0,
"total_deposits" numeric(15,2) default 0,
"total_withdrawals" numeric(15,2) default 0,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."loan_types" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"name" text not null,
"code" text,
"description" text,
"interest_rate" numeric(5,2) not null,
"min_amount" numeric(15,2) not null,
"max_amount" numeric(15,2) not null,
"min_duration_months" integer not null,
"max_duration_months" integer not null,
"requires_approval" boolean default true,
"auto_approve_limit" numeric(15,2),
"status" text default 'active'::text,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"interest_type" text default 'fixed'::text,
"requires_collateral" boolean default false
);
create table public."repayments" (
"id" uuid default gen_random_uuid() not null,
"loan_id" uuid not null,
"organization_id" uuid not null,
"amount" numeric(15,2) not null,
"payment_date" timestamp with time zone not null,
"payment_method" text,
"reference_number" text,
"created_at" timestamp with time zone default now()
);
create table public."transactions" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"member_id" uuid,
"loan_id" uuid,
"wallet_id" uuid,
"transaction_type" text not null,
"amount" numeric(15,2) not null,
"balance_before" numeric(15,2),
"balance_after" numeric(15,2),
"status" text default 'completed'::text,
"payment_method" text,
"reference_number" text,
"description" text,
"metadata" jsonb,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."contributions" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"member_id" uuid not null,
"amount" numeric(15,2) not null,
"contribution_type" text not null,
"description" text,
"contribution_date" timestamp with time zone not null,
"payment_method" text,
"reference_number" text,
"created_at" timestamp with time zone default now()
);
create table public."service_applications" (
"id" uuid default gen_random_uuid() not null,
"service_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"requested_amount" numeric(15,2),
"purpose" text,
"additional_notes" text,
"admin_notes" text,
"status" text default 'pending'::text not null,
"rejection_reason" text,
"application_date" timestamp with time zone not null,
"approved_at" timestamp with time zone,
"approved_by" uuid,
"reviewed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"documents" jsonb default '[]'::jsonb
);
create table public."cooperative_services" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"service_name" text not null,
"category" text not null,
"description" text,
"price" numeric(15,2),
"interest_rate" numeric(5,2),
"min_amount" numeric(15,2),
"max_amount" numeric(15,2),
"repayment_period_months" integer,
"image_url" text,
"eligibility_rules" text,
"application_instructions" text,
"required_documents" jsonb,
"requires_approval" boolean default true,
"auto_approve_limit" numeric(15,2),
"status" text default 'active'::text,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."savings_plans" (
"id" uuid default gen_random_uuid() not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"plan_name" text not null,
"target_amount" numeric(15,2) not null,
"current_amount" numeric(15,2) default 0,
"withdrawal_date" date,
"auto_debit_enabled" boolean default false,
"auto_debit_amount" numeric(15,2),
"auto_debit_frequency" text,
"status" text default 'active'::text,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"description" text,
"lock_until_target" boolean default false,
"start_date" date default CURRENT_DATE,
"contribution_frequency" text default 'monthly'::text
);
create table public."organization_admins" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"user_id" uuid,
"full_name" text not null,
"email" text not null,
"phone" text,
"role" text default 'admin'::text,
"is_primary" boolean default false,
"status" text default 'active'::text,
"last_login" timestamp with time zone,
"login_count" integer default 0,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"password_reset_token" text,
"password_reset_expires" timestamp with time zone,
"password_hash" text
);
create table public."coopeasy_admins_archived" (
"id" uuid default gen_random_uuid() not null,
"user_id" uuid,
"full_name" text not null,
"email" text not null,
"phone" text,
"role" text not null,
"status" text default 'active'::text,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."cooperative_users" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"user_id" uuid,
"member_id" uuid,
"full_name" text not null,
"email" text not null,
"phone" text,
"role" text not null,
"permissions" jsonb,
"status" text default 'active'::text,
"login_url" text,
"last_login" timestamp with time zone,
"login_count" integer default 0,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"is_primary_admin" boolean default false
);
create table public."super_admins" (
"id" uuid default gen_random_uuid() not null,
"user_id" uuid not null,
"full_name" text not null,
"email" text not null,
"phone" text,
"role" text not null,
"assigned_cooperatives" jsonb,
"status" text default 'active'::text,
"last_login" timestamp with time zone,
"login_count" integer default 0,
"created_at" timestamp with time zone default now(),
"created_by" uuid,
"permissions" jsonb default '{"view_reports": true, "manage_settings": true, "create_super_admins": false, "manage_cooperatives": true, "manage_subscriptions": true}'::jsonb,
"updated_at" timestamp with time zone default now()
);
create table public."custom_member_fields" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"field_name" text not null,
"field_type" text not null,
"field_label" text not null,
"is_required" boolean default false,
"options" jsonb,
"placeholder" text,
"display_order" integer default 0,
"created_at" timestamp with time zone default now()
);
create table public."broadcast_messages" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid,
"title" text not null,
"message" text not null,
"recipients" text not null,
"created_by" uuid,
"created_at" timestamp with time zone default now(),
"sent_at" timestamp with time zone
);
create table public."notifications" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid,
"user_id" uuid,
"member_id" uuid,
"title" text not null,
"message" text not null,
"notification_type" text not null,
"related_entity_type" text,
"related_entity_id" uuid,
"is_read" boolean default false,
"created_at" timestamp with time zone default now()
);
create table public."paystack_settings" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"public_key" text not null,
"secret_key" text not null,
"is_active" boolean default true,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"is_enabled" boolean default false
);
create table public."member_pins" (
"id" uuid default gen_random_uuid() not null,
"member_id" uuid not null,
"pin_hash" text not null,
"pin_attempts" integer default 0,
"locked_until" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."staff_activity_logs" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid,
"staff_id" uuid,
"staff_name" text not null,
"staff_email" text,
"staff_role" text not null,
"action" text not null,
"action_category" text not null,
"target_type" text,
"target_id" uuid,
"target_name" text,
"details" jsonb,
"ip_address" text,
"user_agent" text,
"session_id" text,
"is_platform_level" boolean default false,
"created_at" timestamp with time zone default now()
);
create table public."system_logs" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid,
"action_type" text not null,
"actor_id" uuid,
"actor_role" text,
"resource_type" text,
"resource_id" uuid,
"changes" jsonb,
"ip_address" text,
"created_at" timestamp with time zone default now()
);
create table public."withdrawal_requests" (
"id" uuid default gen_random_uuid() not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"amount" numeric(15,2) not null,
"bank_account_number" text not null,
"bank_account_name" text not null,
"bank_code" text not null,
"status" text default 'pending'::text not null,
"rejection_reason" text,
"processed_by" uuid,
"processed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"savings_plan_id" uuid,
"reason" text
);
create table public."system_settings" (
"id" uuid default gen_random_uuid() not null,
"key" text not null,
"value" jsonb not null,
"updated_by" uuid,
"updated_at" timestamp with time zone default now()
);
create table public."super_admin_audit_logs" (
"id" uuid default gen_random_uuid() not null,
"super_admin_id" uuid,
"action" text not null,
"resource_type" text,
"resource_id" text,
"details" jsonb,
"ip_address" text,
"user_agent" text,
"status" text default 'success'::text,
"created_at" timestamp with time zone default now()
);
create table public."cooperative_savings_programs" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"program_name" text not null,
"description" text,
"program_type" text default 'voluntary'::text,
"min_contribution" numeric(15,2) default 0,
"max_contribution" numeric(15,2),
"target_amount" numeric(15,2),
"interest_rate" numeric(5,2) default 0,
"contribution_frequency" text,
"duration_months" integer,
"maturity_date" date,
"allow_early_withdrawal" boolean default false,
"withdrawal_penalty_percent" numeric(5,2) default 0,
"lock_until_maturity" boolean default false,
"requires_approval" boolean default false,
"max_participants" integer,
"enrollment_deadline" date,
"status" text default 'active'::text,
"created_by" uuid,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"registration_deadline" date
);
create table public."savings_withdrawal_requests" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"member_id" uuid not null,
"program_id" uuid not null,
"organization_id" uuid not null,
"requested_amount" numeric(15,2) not null,
"available_balance" numeric(15,2) not null,
"withdrawal_reason" text,
"status" text default 'pending'::text not null,
"reviewed_by" uuid,
"reviewed_at" timestamp with time zone,
"review_notes" text,
"penalty_amount" numeric(15,2) default 0,
"penalty_reason" text,
"payment_method" text,
"transaction_reference" text,
"disbursed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."system_activity_logs" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"user_id" uuid,
"actor_name" text,
"actor_type" text,
"action" text not null,
"action_type" text,
"action_category" text,
"action_description" text,
"target_id" uuid,
"target_type" text,
"target_name" text,
"details" jsonb,
"ip_address" text,
"user_agent" text,
"created_at" timestamp with time zone default now(),
"metadata" jsonb
);
create table public."member_savings_enrollments" (
"id" uuid default gen_random_uuid() not null,
"program_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"enrollment_date" timestamp with time zone default now(),
"monthly_contribution_amount" numeric(15,2) default 0,
"current_balance" numeric(15,2) default 0,
"total_contributed" numeric(15,2) default 0,
"interest_earned" numeric(15,2) default 0,
"total_withdrawn" numeric(15,2) default 0,
"auto_debit_enabled" boolean default false,
"auto_debit_amount" numeric(15,2),
"last_debit_date" date,
"next_debit_date" date,
"status" text default 'pending'::text,
"approval_status" text default 'pending'::text,
"approved_by" uuid,
"approved_at" timestamp with time zone,
"rejection_reason" text,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."savings_program_transactions" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"program_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"transaction_type" text not null,
"amount" numeric(15,2) not null,
"balance_before" numeric(15,2) default 0 not null,
"balance_after" numeric(15,2) default 0 not null,
"source" text,
"destination" text,
"description" text,
"reference_number" text,
"admin_notes" text,
"status" text default 'completed'::text,
"processed_by" uuid,
"processed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."member_wallets" (
"id" uuid default gen_random_uuid() not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"balance" numeric(15,2) default 0,
"total_deposits" numeric(15,2) default 0,
"total_withdrawals" numeric(15,2) default 0,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"last_deposit_date" timestamp with time zone
);
create table public."savings_contribution_requests" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"request_type" text not null,
"amount" numeric(15,2) not null,
"status" text default 'pending'::text not null,
"reason" text,
"notes" text,
"reviewed_by" uuid,
"reviewed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"payment_reference" text
);
create table public."savings_funding_requests" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"program_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"requested_amount" numeric(15,2) not null,
"wallet_balance" numeric(15,2) not null,
"reason" text,
"status" text default 'pending'::text,
"reviewed_by" uuid,
"reviewed_at" timestamp with time zone,
"admin_notes" text,
"transaction_id" uuid,
"processed_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."deleted_organizations_archive" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"organization_name" text not null,
"cooperative_id" text,
"email" text,
"phone" text,
"subscription_plan" text,
"subscription_status" text,
"deleted_by" uuid not null,
"deleted_at" timestamp with time zone default now() not null,
"reason" text,
"organization_data" jsonb,
"created_at" timestamp with time zone default now() not null
);
create table public."subscription_change_history" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"old_plan" text,
"new_plan" text not null,
"change_type" text not null,
"requested_by" uuid,
"approved_by" uuid,
"status" text default 'pending'::text not null,
"amount" numeric(12,2),
"payment_reference" text,
"payment_method" text,
"notes" text,
"old_end_date" timestamp with time zone,
"new_end_date" timestamp with time zone,
"processed_at" timestamp with time zone,
"created_at" timestamp with time zone default now() not null
);
create table public."savings_program_enrollments" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"savings_program_id" uuid not null,
"member_id" uuid not null,
"status" character varying(50) default 'active'::character varying,
"enrollment_date" timestamp without time zone default CURRENT_TIMESTAMP,
"contribution_amount" numeric(12,2) not null,
"contribution_frequency" character varying(50) not null,
"custom_dates" text,
"next_contribution_date" date,
"total_contributed" numeric(12,2) default 0,
"last_contribution_date" timestamp without time zone,
"contributions_count" integer default 0,
"created_at" timestamp without time zone default CURRENT_TIMESTAMP,
"updated_at" timestamp without time zone default CURRENT_TIMESTAMP
);
create table public."savings_contributions" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"member_id" uuid not null,
"program_id" uuid not null,
"organization_id" uuid not null,
"amount" numeric(15,2) not null,
"contribution_type" text not null,
"payment_method" text,
"transaction_reference" text,
"status" text default 'completed'::text not null,
"contribution_date" timestamp with time zone default now(),
"processed_by" uuid,
"notes" text,
"created_at" timestamp with time zone default now()
);
create table public."savings_interest_calculations" (
"id" uuid default gen_random_uuid() not null,
"enrollment_id" uuid not null,
"member_id" uuid not null,
"program_id" uuid not null,
"organization_id" uuid not null,
"calculation_period_start" date not null,
"calculation_period_end" date not null,
"principal_amount" numeric(15,2) not null,
"interest_rate" numeric(5,2) not null,
"interest_earned" numeric(15,2) not null,
"status" text default 'calculated'::text not null,
"paid_at" timestamp with time zone,
"created_at" timestamp with time zone default now()
);
create table public."organizations" (
"id" uuid default gen_random_uuid() not null,
"cooperative_id" text not null,
"name" text not null,
"slug" text not null,
"email" text not null,
"phone" text,
"address" text,
"registration_number" text,
"subscription_plan" text,
"subscription_status" text default 'trial'::text not null,
"subscription_start_date" timestamp with time zone,
"subscription_end_date" timestamp with time zone,
"status" text default 'pending'::text not null,
"notification_email" text,
"notification_phone" text,
"email_alerts_enabled" boolean default true,
"sms_alerts_enabled" boolean default true,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"approved_at" timestamp with time zone,
"approved_by" text,
"admin_created" boolean default false,
"rejected_at" timestamp with time zone,
"rejected_by" text,
"rejection_reason" text,
"subscription_tier" text,
"manual_account_name" character varying(255),
"manual_account_number" character varying(20),
"manual_bank_name" character varying(100),
"manual_bank_code" character varying(10),
"allowed_loan_types" text[] default '{}'::text[],
"organization_type" text,
"year_established" integer,
"primary_sector" text,
"registration_type" text,
"issuing_authority" text,
"date_of_registration" date,
"official_phone" text,
"official_email" text,
"office_street" text,
"office_city" text,
"office_lga" text,
"office_state" text,
"office_country" text default 'Nigeria'::text,
"primary_contact_person" text,
"secondary_contact_person" text,
"min_savings_requirement" numeric,
"loan_eligibility_criteria" text,
"default_repayment_terms" text,
"late_payment_penalty_rate" numeric,
"approval_workflow" text default 'single-stage'::text,
"member_onboarding_rules" text,
"contribution_validation_rules" text,
"loan_disbursement_logic" text,
"member_registration_id" character varying(20)
);
create table public."loans" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"member_id" uuid not null,
"loan_type_id" uuid,
"loan_amount" numeric(15,2) not null,
"interest_rate" numeric(5,2) not null,
"duration_months" integer not null,
"total_amount" numeric(15,2) not null,
"monthly_payment" numeric(15,2) not null,
"balance" numeric(15,2) not null,
"amount_paid" numeric(15,2) default 0,
"purpose" text,
"additional_notes" text,
"applicant_address" text,
"employment_status" text,
"employer_name" text,
"employer_address" text,
"monthly_income" numeric(15,2),
"guarantor_name" text,
"guarantor_phone" text,
"guarantor_email" text,
"guarantor_address" text,
"guarantor_relationship" text,
"guarantor_occupation" text,
"bank_account_number" text,
"bank_account_name" text,
"bank_code" text,
"paystack_account_number" text,
"paystack_account_name" text,
"paystack_bank_name" text,
"paystack_customer_code" text,
"status" text default 'pending'::text not null,
"rejection_reason" text,
"application_date" timestamp with time zone not null,
"approval_date" timestamp with time zone,
"disbursement_date" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"guarantor_approved" boolean default false,
"guarantor_approved_at" timestamp with time zone,
"guarantor_approval_token" text,
"guarantor_approval_expires_at" timestamp with time zone,
"guarantor2_name" text,
"guarantor2_phone" text,
"guarantor2_email" text,
"guarantor2_address" text,
"guarantor2_relationship" text,
"guarantor2_occupation" text,
"guarantor2_approved" boolean default false,
"guarantor2_approved_at" timestamp with time zone,
"reviewed_by" uuid,
"reviewed_at" timestamp with time zone,
"committee_reviewed" boolean default false,
"committee_reviewed_at" timestamp with time zone,
"committee_reviewed_by" uuid,
"disbursement_authorized_by" uuid,
"disbursement_authorized_at" timestamp with time zone,
"last_payment_date" timestamp with time zone,
"next_payment_due_date" timestamp with time zone,
"payments_made" integer default 0,
"payments_remaining" integer,
"days_overdue" integer default 0,
"overdue_amount" numeric(15,2) default 0
);
create table public."member_program_enrollments" (
"id" uuid default gen_random_uuid() not null,
"program_id" uuid not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"enrolled_amount" numeric(15,2) default 0 not null,
"target_amount" numeric(15,2),
"auto_deduct_enabled" boolean default false,
"auto_deduct_amount" numeric(15,2),
"auto_deduct_frequency" text,
"last_auto_deduct_date" date,
"next_auto_deduct_date" date,
"enrollment_status" text default 'active'::text not null,
"enrollment_date" timestamp with time zone default now(),
"maturity_date" date,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"total_contributed" numeric(15,2) default 0,
"last_contribution_date" timestamp with time zone,
"contribution_count" integer default 0,
"enrollment_notes" text
);
create table public."savings_programs" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"program_name" text not null,
"description" text,
"program_type" text not null,
"minimum_contribution" numeric(15,2) default 0 not null,
"maximum_contribution" numeric(15,2),
"interest_rate" numeric(5,2) default 0,
"interest_calculation_method" text default 'none'::text,
"interest_period" text default 'monthly'::text,
"lock_in_period_days" integer default 0,
"program_duration_months" integer,
"maturity_date" date,
"contribution_frequency" text default 'flexible'::text,
"auto_deduct_enabled" boolean default false,
"max_participants" integer,
"current_participants" integer default 0,
"is_active" boolean default true,
"enrollment_open" boolean default true,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now(),
"created_by" uuid,
"total_contributions_target" numeric(15,2),
"total_contributions_actual" numeric(15,2) default 0,
"enrollment_start_date" timestamp with time zone,
"enrollment_end_date" timestamp with time zone,
"requires_approval" boolean default false,
"service_categories" text[],
"program_rules" jsonb,
"metadata" jsonb
);
create table public."loan_eligibility_rules" (
"id" uuid default gen_random_uuid() not null,
"organization_id" uuid not null,
"loan_type_id" uuid,
"minimum_membership_months" integer default 6,
"minimum_savings_balance" numeric(15,2) default 0,
"savings_to_loan_ratio" numeric(5,2),
"require_contributions_up_to_date" boolean default true,
"maximum_outstanding_contributions" numeric(15,2) default 0,
"allow_multiple_loans" boolean default false,
"maximum_active_loans" integer default 1,
"check_previous_defaults" boolean default true,
"maximum_defaults_allowed" integer default 0,
"require_clean_payment_history" boolean default false,
"guarantors_required" integer default 1,
"guarantor_must_be_member" boolean default true,
"guarantor_minimum_savings" numeric(15,2),
"age_restriction_min" integer default 18,
"age_restriction_max" integer,
"employment_required" boolean default false,
"max_loan_multiplier" numeric(5,2) default 3.0,
"max_loan_based_on" text default 'savings'::text,
"is_active" boolean default true,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."loan_repayment_schedules" (
"id" uuid default gen_random_uuid() not null,
"loan_id" uuid not null,
"organization_id" uuid not null,
"member_id" uuid not null,
"installment_number" integer not null,
"due_date" date not null,
"principal_amount" numeric(15,2) not null,
"interest_amount" numeric(15,2) not null,
"total_amount" numeric(15,2) not null,
"amount_paid" numeric(15,2) default 0,
"balance" numeric(15,2),
"status" text default 'pending'::text,
"paid_date" timestamp with time zone,
"payment_reference" text,
"days_overdue" integer default 0,
"late_fee" numeric(15,2) default 0,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."loan_status_history" (
"id" uuid default gen_random_uuid() not null,
"loan_id" uuid not null,
"organization_id" uuid not null,
"old_status" text,
"new_status" text not null,
"changed_by" uuid,
"changed_by_type" text,
"changed_by_name" text,
"reason" text,
"notes" text,
"metadata" jsonb,
"created_at" timestamp with time zone default now()
);
create table public."loan_guarantor_approvals" (
"id" uuid default gen_random_uuid() not null,
"loan_id" uuid not null,
"organization_id" uuid not null,
"guarantor_name" text not null,
"guarantor_phone" text not null,
"guarantor_email" text,
"guarantor_type" text default 'primary'::text,
"guarantor_member_id" uuid,
"approval_status" text default 'pending'::text,
"approval_token" text,
"token_expires_at" timestamp with time zone,
"approved_at" timestamp with time zone,
"declined_at" timestamp with time zone,
"decline_reason" text,
"notification_sent" boolean default false,
"notification_sent_at" timestamp with time zone,
"reminder_count" integer default 0,
"last_reminder_at" timestamp with time zone,
"created_at" timestamp with time zone default now(),
"updated_at" timestamp with time zone default now()
);
create table public."loan_eligibility_checks" (
"id" uuid default gen_random_uuid() not null,
"member_id" uuid not null,
"organization_id" uuid not null,
"loan_type_id" uuid,
"requested_amount" numeric(15,2),
"requested_duration" integer,
"is_eligible" boolean not null,
"eligibility_score" numeric(5,2),
"checks_passed" jsonb,
"checks_failed" jsonb,
"membership_duration_months" integer,
"current_savings_balance" numeric(15,2),
"active_loans_count" integer,
"total_outstanding_amount" numeric(15,2),
"payment_history_status" text,
"max_eligible_amount" numeric(15,2),
"recommended_amount" numeric(15,2),
"created_at" timestamp with time zone default now()
);
alter table public."members" add UNIQUE (organization_id, email);
alter table public."members" add UNIQUE (organization_id, member_id);
alter table public."members" add PRIMARY KEY (id);
alter table public."members" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'active'::text, 'inactive'::text, 'suspended'::text, 'rejected'::text])));
alter table public."cooperative_wallets" add UNIQUE (organization_id);
alter table public."cooperative_wallets" add PRIMARY KEY (id);
alter table public."loan_types" add PRIMARY KEY (id);
alter table public."loan_types" add CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])));
alter table public."repayments" add PRIMARY KEY (id);
alter table public."transactions" add PRIMARY KEY (id);
alter table public."transactions" add CHECK ((status = ANY (ARRAY['pending'::text, 'completed'::text, 'failed'::text, 'reversed'::text])));
alter table public."transactions" add CHECK ((transaction_type = ANY (ARRAY['deposit'::text, 'withdrawal'::text, 'transfer'::text, 'repayment'::text, 'fee'::text, 'loan_disbursement'::text, 'loan_repayment'::text, 'contribution'::text])));
alter table public."contributions" add CHECK ((contribution_type = ANY (ARRAY['savings'::text, 'shares'::text, 'entrance_fee'::text, 'other'::text])));
alter table public."contributions" add PRIMARY KEY (id);
alter table public."service_applications" add PRIMARY KEY (id);
alter table public."service_applications" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table public."cooperative_services" add PRIMARY KEY (id);
alter table public."cooperative_services" add CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])));
alter table public."savings_plans" add CHECK ((auto_debit_frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'yearly'::text])));
alter table public."savings_plans" add PRIMARY KEY (id);
alter table public."savings_plans" add CHECK ((status = ANY (ARRAY['active'::text, 'completed'::text, 'cancelled'::text])));
alter table public."organization_admins" add UNIQUE (organization_id, email);
alter table public."organization_admins" add PRIMARY KEY (id);
alter table public."organization_admins" add CHECK ((role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'manager'::text])));
alter table public."organization_admins" add CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'inactive'::text])));
alter table public."coopeasy_admins_archived" add UNIQUE (email);
alter table public."coopeasy_admins_archived" add PRIMARY KEY (id);
alter table public."coopeasy_admins_archived" add CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'inactive'::text])));
alter table public."cooperative_users" add UNIQUE (organization_id, email);
alter table public."cooperative_users" add PRIMARY KEY (id);
alter table public."cooperative_users" add CHECK ((role = ANY (ARRAY['admin'::text, 'loan_officer'::text, 'auditor'::text, 'account_officer'::text, 'cashier'::text])));
alter table public."cooperative_users" add CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'inactive'::text])));
alter table public."super_admins" add UNIQUE (email);
alter table public."super_admins" add PRIMARY KEY (id);
alter table public."super_admins" add CHECK ((role = ANY (ARRAY['registration_handler'::text, 'approval_handler'::text, 'support_handler'::text, 'manager'::text, 'super_admin'::text])));
alter table public."super_admins" add CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'inactive'::text])));
alter table public."custom_member_fields" add CHECK ((field_type = ANY (ARRAY['text'::text, 'email'::text, 'phone'::text, 'date'::text, 'number'::text, 'select'::text, 'textarea'::text, 'checkbox'::text])));
alter table public."custom_member_fields" add PRIMARY KEY (id);
alter table public."broadcast_messages" add PRIMARY KEY (id);
alter table public."notifications" add PRIMARY KEY (id);
alter table public."paystack_settings" add UNIQUE (organization_id);
alter table public."paystack_settings" add PRIMARY KEY (id);
alter table public."member_pins" add UNIQUE (member_id);
alter table public."member_pins" add PRIMARY KEY (id);
alter table public."staff_activity_logs" add PRIMARY KEY (id);
alter table public."system_logs" add PRIMARY KEY (id);
alter table public."withdrawal_requests" add PRIMARY KEY (id);
alter table public."withdrawal_requests" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'completed'::text])));
alter table public."system_settings" add UNIQUE (key);
alter table public."system_settings" add PRIMARY KEY (id);
alter table public."super_admin_audit_logs" add PRIMARY KEY (id);
alter table public."super_admin_audit_logs" add CHECK ((status = ANY (ARRAY['success'::text, 'failure'::text, 'warning'::text])));
alter table public."cooperative_savings_programs" add CHECK (((max_contribution IS NULL) OR (max_contribution >= min_contribution)));
alter table public."cooperative_savings_programs" add CHECK ((contribution_frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'quarterly'::text, 'yearly'::text, 'flexible'::text])));
alter table public."cooperative_savings_programs" add CHECK (((interest_rate >= (0)::numeric) AND (interest_rate <= (100)::numeric)));
alter table public."cooperative_savings_programs" add CHECK ((min_contribution >= (0)::numeric));
alter table public."cooperative_savings_programs" add PRIMARY KEY (id);
alter table public."cooperative_savings_programs" add CHECK ((program_type = ANY (ARRAY['voluntary'::text, 'mandatory'::text, 'target_based'::text])));
alter table public."cooperative_savings_programs" add CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text, 'closed'::text, 'completed'::text])));
alter table public."savings_withdrawal_requests" add CHECK ((penalty_amount >= (0)::numeric));
alter table public."savings_withdrawal_requests" add CHECK ((requested_amount > (0)::numeric));
alter table public."savings_withdrawal_requests" add CHECK ((payment_method = ANY (ARRAY['wallet'::text, 'bank_transfer'::text, 'cash'::text, 'card'::text])));
alter table public."savings_withdrawal_requests" add PRIMARY KEY (id);
alter table public."savings_withdrawal_requests" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'completed'::text])));
alter table public."system_activity_logs" add PRIMARY KEY (id);
alter table public."member_savings_enrollments" add CHECK ((approval_status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table public."member_savings_enrollments" add CHECK ((current_balance >= (0)::numeric));
alter table public."member_savings_enrollments" add CHECK ((interest_earned >= (0)::numeric));
alter table public."member_savings_enrollments" add CHECK ((monthly_contribution_amount >= (0)::numeric));
alter table public."member_savings_enrollments" add PRIMARY KEY (id);
alter table public."member_savings_enrollments" add UNIQUE (program_id, member_id);
alter table public."member_savings_enrollments" add CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'paused'::text, 'completed'::text, 'cancelled'::text])));
alter table public."member_savings_enrollments" add CHECK ((total_contributed >= (0)::numeric));
alter table public."member_savings_enrollments" add CHECK ((total_withdrawn >= (0)::numeric));
alter table public."savings_program_transactions" add CHECK ((amount > (0)::numeric));
alter table public."savings_program_transactions" add CHECK ((destination = ANY (ARRAY['wallet'::text, 'bank'::text, 'program'::text])));
alter table public."savings_program_transactions" add PRIMARY KEY (id);
alter table public."savings_program_transactions" add UNIQUE (reference_number);
alter table public."savings_program_transactions" add CHECK ((source = ANY (ARRAY['wallet'::text, 'bank'::text, 'cash'::text, 'transfer'::text, 'auto_debit'::text])));
alter table public."savings_program_transactions" add CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'reversed'::text])));
alter table public."savings_program_transactions" add CHECK ((transaction_type = ANY (ARRAY['deposit'::text, 'withdrawal'::text, 'interest'::text, 'penalty'::text, 'refund'::text])));
alter table public."member_wallets" add CHECK ((balance >= (0)::numeric));
alter table public."member_wallets" add UNIQUE (member_id, organization_id);
alter table public."member_wallets" add PRIMARY KEY (id);
alter table public."savings_contribution_requests" add CHECK ((amount > (0)::numeric));
alter table public."savings_contribution_requests" add PRIMARY KEY (id);
alter table public."savings_contribution_requests" add CHECK ((request_type = ANY (ARRAY['contribution'::text, 'withdrawal'::text])));
alter table public."savings_contribution_requests" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table public."savings_funding_requests" add PRIMARY KEY (id);
alter table public."savings_funding_requests" add CHECK ((requested_amount > (0)::numeric));
alter table public."savings_funding_requests" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'processed'::text])));
alter table public."deleted_organizations_archive" add PRIMARY KEY (id);
alter table public."subscription_change_history" add CHECK ((change_type = ANY (ARRAY['upgrade'::text, 'downgrade'::text, 'renewal'::text, 'extension'::text, 'cancellation'::text])));
alter table public."subscription_change_history" add PRIMARY KEY (id);
alter table public."subscription_change_history" add CHECK ((status = ANY (ARRAY['pending'::text, 'completed'::text, 'rejected'::text, 'cancelled'::text])));
alter table public."savings_program_enrollments" add PRIMARY KEY (id);
alter table public."savings_contributions" add CHECK ((amount > (0)::numeric));
alter table public."savings_contributions" add CHECK ((contribution_type = ANY (ARRAY['manual'::text, 'auto-deduct'::text, 'interest'::text, 'bonus'::text, 'transfer'::text])));
alter table public."savings_contributions" add CHECK ((payment_method = ANY (ARRAY['wallet'::text, 'bank_transfer'::text, 'cash'::text, 'card'::text, 'system'::text])));
alter table public."savings_contributions" add PRIMARY KEY (id);
alter table public."savings_contributions" add CHECK ((status = ANY (ARRAY['pending'::text, 'completed'::text, 'failed'::text, 'reversed'::text])));
alter table public."savings_interest_calculations" add CHECK ((interest_earned >= (0)::numeric));
alter table public."savings_interest_calculations" add CHECK ((principal_amount >= (0)::numeric));
alter table public."savings_interest_calculations" add PRIMARY KEY (id);
alter table public."savings_interest_calculations" add CHECK ((status = ANY (ARRAY['calculated'::text, 'approved'::text, 'paid'::text])));
alter table public."organizations" add UNIQUE (cooperative_id);
alter table public."organizations" add UNIQUE (member_registration_id);
alter table public."organizations" add PRIMARY KEY (id);
alter table public."organizations" add UNIQUE (slug);
alter table public."organizations" add CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'paused'::text, 'suspended'::text, 'rejected'::text])));
alter table public."organizations" add CHECK ((subscription_plan = ANY (ARRAY['trial'::text, 'basic_monthly'::text, 'basic_annual'::text, 'standard_monthly'::text, 'standard_annual'::text, 'premium_monthly'::text, 'premium_annual'::text])));
alter table public."organizations" add CHECK ((subscription_status = ANY (ARRAY['trial'::text, 'active'::text, 'expired'::text, 'paused'::text, 'suspended'::text, 'pending_payment'::text, 'cancelled'::text])));
alter table public."organizations" add CHECK ((subscription_tier = ANY (ARRAY['trial'::text, 'basic'::text, 'standard'::text, 'premium'::text])));
alter table public."loans" add PRIMARY KEY (id);
alter table public."loans" add CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'disbursed'::text, 'active'::text, 'completed'::text, 'defaulted'::text])));
alter table public."member_program_enrollments" add CHECK ((auto_deduct_frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'quarterly'::text])));
alter table public."member_program_enrollments" add CHECK ((enrollment_status = ANY (ARRAY['active'::text, 'paused'::text, 'completed'::text, 'withdrawn'::text])));
alter table public."member_program_enrollments" add PRIMARY KEY (id);
alter table public."member_program_enrollments" add CHECK ((enrolled_amount >= (0)::numeric));
alter table public."member_program_enrollments" add UNIQUE (program_id, member_id);
alter table public."savings_programs" add CHECK ((minimum_contribution >= (0)::numeric));
alter table public."savings_programs" add CHECK ((contribution_frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'quarterly'::text, 'one-time'::text, 'flexible'::text])));
alter table public."savings_programs" add CHECK ((interest_calculation_method = ANY (ARRAY['simple'::text, 'compound'::text, 'none'::text])));
alter table public."savings_programs" add CHECK ((interest_period = ANY (ARRAY['daily'::text, 'monthly'::text, 'quarterly'::text, 'annually'::text])));
alter table public."savings_programs" add PRIMARY KEY (id);
alter table public."savings_programs" add CHECK ((program_type = ANY (ARRAY['fixed'::text, 'flexible'::text, 'target'::text, 'thrift'::text, 'investment'::text])));
alter table public."savings_programs" add CHECK (((interest_rate >= (0)::numeric) AND (interest_rate <= (100)::numeric)));
alter table public."savings_programs" add CHECK (((maximum_contribution IS NULL) OR (maximum_contribution >= minimum_contribution)));
alter table public."loan_eligibility_rules" add PRIMARY KEY (id);
alter table public."loan_repayment_schedules" add PRIMARY KEY (id);
alter table public."loan_status_history" add PRIMARY KEY (id);
alter table public."loan_guarantor_approvals" add UNIQUE (approval_token);
alter table public."loan_guarantor_approvals" add PRIMARY KEY (id);
alter table public."loan_eligibility_checks" add PRIMARY KEY (id);
alter table public."members" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."members" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."cooperative_wallets" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_types" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."repayments" add FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE;
alter table public."repayments" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."transactions" add FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE SET NULL;
alter table public."transactions" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."transactions" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."contributions" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."contributions" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."service_applications" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."service_applications" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."service_applications" add FOREIGN KEY (service_id) REFERENCES cooperative_services(id) ON DELETE CASCADE;
alter table public."cooperative_services" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_plans" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_plans" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."organization_admins" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."organization_admins" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."coopeasy_admins_archived" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."cooperative_users" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL;
alter table public."cooperative_users" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."cooperative_users" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."super_admins" add FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."super_admins" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."custom_member_fields" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."broadcast_messages" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."notifications" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."notifications" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."notifications" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."paystack_settings" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."member_pins" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."staff_activity_logs" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."system_logs" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."withdrawal_requests" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."withdrawal_requests" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."withdrawal_requests" add FOREIGN KEY (savings_plan_id) REFERENCES savings_plans(id) ON DELETE SET NULL;
alter table public."super_admin_audit_logs" add FOREIGN KEY (super_admin_id) REFERENCES super_admins(id) ON DELETE SET NULL;
alter table public."cooperative_savings_programs" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_withdrawal_requests" add FOREIGN KEY (enrollment_id) REFERENCES member_program_enrollments(id) ON DELETE CASCADE;
alter table public."savings_withdrawal_requests" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_withdrawal_requests" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_withdrawal_requests" add FOREIGN KEY (program_id) REFERENCES savings_programs(id) ON DELETE CASCADE;
alter table public."savings_withdrawal_requests" add FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
alter table public."system_activity_logs" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."system_activity_logs" add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public."member_savings_enrollments" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."member_savings_enrollments" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."member_savings_enrollments" add FOREIGN KEY (program_id) REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE;
alter table public."savings_program_transactions" add FOREIGN KEY (enrollment_id) REFERENCES member_savings_enrollments(id) ON DELETE CASCADE;
alter table public."savings_program_transactions" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_program_transactions" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_program_transactions" add FOREIGN KEY (program_id) REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE;
alter table public."member_wallets" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."member_wallets" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_contribution_requests" add FOREIGN KEY (enrollment_id) REFERENCES member_program_enrollments(id) ON DELETE CASCADE;
alter table public."savings_contribution_requests" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_contribution_requests" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_contribution_requests" add FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
alter table public."savings_funding_requests" add FOREIGN KEY (enrollment_id) REFERENCES member_savings_enrollments(id) ON DELETE CASCADE;
alter table public."savings_funding_requests" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_funding_requests" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_funding_requests" add FOREIGN KEY (program_id) REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE;
alter table public."savings_funding_requests" add FOREIGN KEY (transaction_id) REFERENCES savings_program_transactions(id);
alter table public."subscription_change_history" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_contributions" add FOREIGN KEY (enrollment_id) REFERENCES member_program_enrollments(id) ON DELETE CASCADE;
alter table public."savings_contributions" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_contributions" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_contributions" add FOREIGN KEY (processed_by) REFERENCES auth.users(id);
alter table public."savings_contributions" add FOREIGN KEY (program_id) REFERENCES savings_programs(id) ON DELETE CASCADE;
alter table public."savings_interest_calculations" add FOREIGN KEY (enrollment_id) REFERENCES member_program_enrollments(id) ON DELETE CASCADE;
alter table public."savings_interest_calculations" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."savings_interest_calculations" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."savings_interest_calculations" add FOREIGN KEY (program_id) REFERENCES savings_programs(id) ON DELETE CASCADE;
alter table public."loans" add FOREIGN KEY (committee_reviewed_by) REFERENCES cooperative_users(id);
alter table public."loans" add FOREIGN KEY (disbursement_authorized_by) REFERENCES cooperative_users(id);
alter table public."loans" add FOREIGN KEY (loan_type_id) REFERENCES loan_types(id) ON DELETE SET NULL;
alter table public."loans" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."loans" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loans" add FOREIGN KEY (reviewed_by) REFERENCES cooperative_users(id);
alter table public."member_program_enrollments" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."member_program_enrollments" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."member_program_enrollments" add FOREIGN KEY (program_id) REFERENCES savings_programs(id) ON DELETE CASCADE;
alter table public."savings_programs" add FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public."savings_programs" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_eligibility_rules" add FOREIGN KEY (loan_type_id) REFERENCES loan_types(id) ON DELETE CASCADE;
alter table public."loan_eligibility_rules" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_repayment_schedules" add FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE;
alter table public."loan_repayment_schedules" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."loan_repayment_schedules" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_status_history" add FOREIGN KEY (changed_by) REFERENCES cooperative_users(id);
alter table public."loan_status_history" add FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE;
alter table public."loan_status_history" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_guarantor_approvals" add FOREIGN KEY (guarantor_member_id) REFERENCES members(id);
alter table public."loan_guarantor_approvals" add FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE;
alter table public."loan_guarantor_approvals" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public."loan_eligibility_checks" add FOREIGN KEY (loan_type_id) REFERENCES loan_types(id);
alter table public."loan_eligibility_checks" add FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE;
alter table public."loan_eligibility_checks" add FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
grant all on all tables in schema public to anon, authenticated, service_role;

-- PGlite test double for the Supabase Vault extension used by payment settings.
create schema vault;
create table vault.decrypted_secrets(id uuid primary key default gen_random_uuid(),decrypted_secret text);
create function vault.create_secret(text) returns uuid language sql as 'insert into vault.decrypted_secrets(decrypted_secret)values($1)returning id';
revoke all on function vault.create_secret(text) from public;
grant usage on schema vault to service_role;
grant select,insert on vault.decrypted_secrets to service_role;
grant execute on function vault.create_secret(text) to service_role;
