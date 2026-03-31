import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { StaffNav } from "@/components/staff/staff-nav"
import { EnhancedLoanOfficerDashboard } from "@/components/staff/enhanced-loan-officer-dashboard"
import { EnhancedAuditorDashboard } from "@/components/staff/enhanced-auditor-dashboard"
import { AdminDashboard } from "@/components/staff/admin-dashboard-view"
import { LoanOfficerDashboard } from "@/components/staff/loan-officer-dashboard" // Added import for LoanOfficerDashboard
import { AuditorDashboard } from "@/components/staff/auditor-dashboard" // Added import for AuditorDashboard

export default async function StaffDashboardPage() {
  const session = await getStaffSession()

  if (!session) {
    redirect("/staff/login")
  }

  const adminClient = createAdminClient()

  // Get organization details
  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", session.organizationId)
    .maybeSingle()

  if (!organization) {
    redirect("/staff/login")
  }

  // Get cooperative wallet
  const { data: cooperativeWallet } = await adminClient
    .from("cooperative_wallets")
    .select("*")
    .eq("organization_id", session.organizationId)
    .maybeSingle()

  // Get loan applications
  const { data: loanApplications } = await adminClient
    .from("loans")
    .select(`
      *,
      members (
        id, full_name, member_id, email, phone,
        bank_account_name, bank_account_number, bank_code,
        first_name, last_name,
        virtual_account_number, virtual_account_bank, virtual_account_name
      ),
      loan_types (name, code, interest_rate)
    `)
    .eq("organization_id", session.organizationId)
    .order("application_date", { ascending: false })

  // Get service applications
  const { data: serviceApplications } = await adminClient
    .from("service_applications")
    .select(`
      *,
      members (id, full_name, member_id, email, phone),
      cooperative_services (service_name, price, category)
    `)
    .eq("organization_id", session.organizationId)
    .order("application_date", { ascending: false })

  // Get loan types
  const { data: loanTypes } = await adminClient
    .from("loan_types")
    .select("*")
    .eq("organization_id", session.organizationId)
    .eq("status", "active")

  // Get members count
  const { count: membersCount } = await adminClient
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", session.organizationId)
    .eq("status", "active")

  // Get recent transactions
  const { data: recentTransactions } = await adminClient
    .from("wallet_transactions")
    .select("*")
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })
    .limit(10)

  // Stats
  const pendingLoans = loanApplications?.filter((l) => l.status === "pending").length || 0
  const approvedLoans = loanApplications?.filter((l) => l.status === "approved").length || 0
  const disbursedLoans = loanApplications?.filter((l) => l.status === "disbursed").length || 0
  const pendingServices = serviceApplications?.filter((s) => s.status === "pending").length || 0

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "admin":
        return "bg-purple-100 text-purple-800"
      case "loan_officer":
        return "bg-blue-100 text-blue-800"
      case "auditor":
        return "bg-orange-100 text-orange-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getRoleDisplayName = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrator (Full Access)"
      case "loan_officer":
        return "Loan Officer"
      case "auditor":
        return "Auditor"
      default:
        return role.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={session.organizationName}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {session.role === "loan_officer" && (
          <EnhancedLoanOfficerDashboard />
        )}

        {session.role === "auditor" && (
          <EnhancedAuditorDashboard />
        )}

        {session.role === "admin" && <AdminDashboard organizationId={session.organizationId} staffSession={session} />}
      </main>
    </div>
  )
}
