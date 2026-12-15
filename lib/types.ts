// Subscription plan types - must match database constraint
export type SubscriptionPlan = "trial" | "basic_monthly" | "basic_annual" | "standard_monthly" | "standard_annual" | "premium_monthly" | "premium_annual"

export type SubscriptionStatus = 
  | "trial" 
  | "active" 
  | "expired" 
  | "paused" 
  | "suspended" 
  | "pending_payment" 
  | "cancelled"

export type OrganizationStatus = "pending" | "active" | "approved" | "paused" | "suspended" | "rejected"

export interface Organization {
  id: string
  name: string
  slug: string
  cooperative_id: string
  portal_subdomain?: string
  business_description?:string | null
  social_links?:string | null
  email: string
  phone?: string
  address?: string
  registration_type?: string
  date_of_registration?: string
  registration_number?: string
  subscription_plan?: SubscriptionPlan
  subscription_start_date?: string
  subscription_end_date?: string
  subscription_status: SubscriptionStatus
  status: OrganizationStatus
  rejection_reason?: string
  admin_created?: boolean
  approved_by?: string
  approved_at?: string
  created_at: string
  updated_at: string
}

export interface Member {
  first_name?: string
  last_name?: string
  occupation?: string
  total_contributions?: number
  total_loans?: number
  id: string
  organization_id: string
  member_id: string
  user_id?: string
  full_name: string
  email: string
  phone?: string
  address?: string
  status: "pending" | "active" | "inactive" | "suspended"
  date_joined?: string
  temporary_password?: string
  password_changed?: boolean
  login_attempts?: number
  locked_until?: string
  last_login?: string
  created_at: string
}

export interface Contribution {
  id: string
  organization_id: string
  member_id: string
  amount: number
  contribution_type: "savings" | "shares" | "entrance_fee" | "other"
  description?: string
  contribution_date: string
  payment_method?: string
  reference_number?: string
  created_at: string
}

export interface Loan {
  id: string
  organization_id: string
  member_id: string
  loan_amount: number
  interest_rate: number
  duration_months: number
  total_repayment: number
  monthly_payment: number
  purpose?: string
  status: "pending" | "approved" | "rejected" | "disbursed" | "completed" | "defaulted"
  rejection_reason?: string
  application_date: string
  approval_date?: string
  disbursement_date?: string
  created_at: string
}

export interface LoanRepayment {
  id: string
  loan_id: string
  organization_id: string
  amount: number
  payment_date: string
  payment_method?: string
  reference_number?: string
  created_at: string
}

export interface Notification {
  id: string
  organization_id?: string
  user_id?: string
  member_id?: string
  title: string
  message: string
  notification_type: string
  is_read: boolean
  related_entity_type?: string
  related_entity_id?: string
  created_at: string
}

export interface CooperativeService {
  id: string
  organization_id: string
  service_name: string
  category: string
  description?: string
  price?: number
  interest_rate?: number
  repayment_period_months?: number
  image_url?: string
  eligibility_rules?: string
  application_instructions?: string
  required_documents?: string[]
  status: "active" | "inactive"
  created_at: string
  updated_at: string
}

export interface ServiceApplication {
  id: string
  service_id: string
  member_id: string
  organization_id: string
  status: "pending" | "approved" | "rejected"
  notes?: string
  rejection_reason?: string
  application_date: string
  approved_at?: string
  approved_by?: string
  created_at: string
}

export interface TrustCoopAdmin {
  id: string
  user_id: string
  full_name: string
  email: string
  phone?: string
  role: "registration_handler" | "approval_handler" | "support_handler" | "manager"
  status: "active" | "suspended" | "inactive"
  assigned_cooperatives?: string[]
  last_login?: string
  login_count?: number
  created_at: string
}

export interface SuperAdmin {
  id: string
  user_id: string
  full_name: string
  email: string
  phone?: string
  role: "super_admin" | "admin" | "support"
  permissions?: {
    manage_cooperatives?: boolean
    manage_subscriptions?: boolean
    manage_staff?: boolean
    view_reports?: boolean
    send_broadcasts?: boolean
    system_settings?: boolean
  }
  status: "active" | "inactive" | "suspended"
  last_login?: string
  created_at: string
  updated_at: string
}

export interface SubscriptionPlanConfig {
  id: string
  code: SubscriptionPlan
  name: string
  description?: string
  price_kobo: number
  price_naira: number
  currency: string
  duration_months: number
  features?: string[]
  max_members?: number
  max_staff?: number
  is_active: boolean
  is_featured: boolean
  display_order: number
  created_at: string
  updated_at: string
}

export interface SubscriptionPayment {
  id: string
  organization_id: string
  plan_id?: string
  amount_kobo: number
  amount_naira: number
  currency: string
  subscription_start_date: string
  subscription_end_date: string
  status: "pending" | "processing" | "completed" | "failed" | "refunded" | "cancelled"
  payment_method?: "paystack" | "bank_transfer" | "cash" | "manual" | "free"
  paystack_reference?: string
  paystack_transaction_id?: string
  processed_by?: string
  processed_at?: string
  notes?: string
  created_at: string
  updated_at: string
}

export interface CooperativeUser {
  id: string
  organization_id: string
  user_id?: string
  member_id?: string
  full_name: string
  email: string
  phone?: string
  role: "admin" | "loan_officer" | "auditor"
  permissions?: Record<string, any>
  status: "active" | "suspended" | "inactive"
  login_url?: string
  last_login?: string
  login_count?: number
  created_at: string
}

export interface UserSession {
  userId: string
  userDbId: string
  email: string
  fullName: string
  role:
    | "trustcoop_admin"
    | "trustcoop_staff"
    | "cooperative_admin"
    | "cooperative_staff"
    | "loan_officer"
    | "auditor"
    | "member"
  organizationId?: string
  organizationSlug?: string
  dashboardUrl: string
  expiresAt: number
}

export interface ActivityLog {
  id: string
  organization_id?: string
  user_id?: string
  member_id?: string
  staff_name: string
  staff_email?: string
  staff_role: string
  action: string
  action_category: string
  target_type?: string
  target_id?: string
  target_name?: string
  details?: Record<string, any>
  ip_address?: string
  user_agent?: string
  session_id?: string
  is_platform_level?: boolean
  created_at: string
}

