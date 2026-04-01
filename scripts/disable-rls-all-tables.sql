-- Disable RLS on all tables so server-side service-role client
-- and authenticated page queries are never blocked.
-- All authorization is now enforced at the application layer
-- via getAdminSession(), getStaffSession(), getMemberSession(),
-- getSuperAdminSession(), and createAdminClient().

ALTER TABLE public.contributions                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_users            DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_wallets          DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.deleted_organizations_archive DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_types                   DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans                        DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_program_enrollments   DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_wallets               DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.members                      DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_admins          DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.paystack_settings            DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.repayments                   DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_contribution_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_contributions        DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_interest_calculations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_programs             DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_withdrawal_requests  DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_change_history  DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admins                 DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_activity_logs         DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings              DISABLE ROW LEVEL SECURITY;
