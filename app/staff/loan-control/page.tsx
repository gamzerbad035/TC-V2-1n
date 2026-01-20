import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { StaffNav } from "@/components/staff/staff-nav"
import { LoanControlDashboard } from "@/components/staff/loan-control-dashboard"

export const dynamic = "force-dynamic"

export default async function LoanControlPage() {
  const session = await getStaffSession()

  if (!session) {
    redirect("/staff/login")
  }

  // Only loan officers and admins can access
  if (session.role !== "loan_officer" && session.role !== "admin") {
    redirect("/staff/dashboard")
  }

  const adminClient = createAdminClient()
  const orgId = session.organizationId

  // Fetch organization
  const { data: org } = await adminClient.from("organizations").select("name").eq("id", orgId).single()

  // Fetch all loans
  const { data: loansData, error: loansError } = await adminClient
    .from("loans")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })

  if (loansError) {
    console.error("[v0] Error fetching loans:", loansError)
  }

  const loans = loansData || []

  // Fetch all service applications
  const { data: serviceAppsData, error: serviceAppsError } = await adminClient
    .from("service_applications")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })

  if (serviceAppsError) {
    console.error("[v0] Error fetching service applications:", serviceAppsError)
  }

  const serviceApps = serviceAppsData || []

  // Get unique member IDs
  const memberIds = [
    ...new Set([...loans.map((l) => l.member_id), ...serviceApps.map((s) => s.member_id)].filter(Boolean)),
  ]

  // Fetch members
  const { data: membersData } =
    memberIds.length > 0
      ? await adminClient
          .from("members")
          .select(
            "id, full_name, email, phone, member_id, status, address, occupation, date_of_birth, virtual_account_number, virtual_account_bank, bank_account_number, bank_account_name, bank_code",
          )
          .in("id", memberIds)
      : { data: [] }

  const members = membersData || []

  // Get loan type IDs
  const loanTypeIds = [...new Set(loans.map((l) => l.loan_type_id).filter(Boolean))]

  // Fetch loan types
  const { data: loanTypesData } =
    loanTypeIds.length > 0
      ? await adminClient
          .from("loan_types")
          .select("id, name, code, interest_rate, interest_type")
          .in("id", loanTypeIds)
      : { data: [] }

  const loanTypes = loanTypesData || []

  // Get service IDs
  const serviceIds = [...new Set(serviceApps.map((s) => s.service_id).filter(Boolean))]

  // Fetch services
  const { data: servicesData } =
    serviceIds.length > 0
      ? await adminClient
          .from("cooperative_services")
          .select("id, service_name, price, description")
          .in("id", serviceIds)
      : { data: [] }

  const services = servicesData || []

  // Fetch cooperative wallet
  const { data: wallet } = await adminClient
    .from("cooperative_wallets")
    .select("balance, total_loans_disbursed, total_repayments_received")
    .eq("organization_id", orgId)
    .single()

  // Create lookup maps
  const membersMap = new Map(members.map((m) => [m.id, m]))
  const loanTypesMap = new Map(loanTypes.map((lt) => [lt.id, lt]))
  const servicesMap = new Map(services.map((s) => [s.id, s]))

  // Combine data
  const loansWithDetails = loans.map((loan) => ({
    ...loan,
    member: membersMap.get(loan.member_id) || null,
    loanType: loanTypesMap.get(loan.loan_type_id) || null,
  }))

  const serviceAppsWithDetails = serviceApps.map((app) => ({
    ...app,
    member: membersMap.get(app.member_id) || null,
    service: servicesMap.get(app.service_id) || null,
  }))

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={org?.name || session.organizationName || ""}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <LoanControlDashboard
          loans={loansWithDetails}
          serviceApplications={serviceAppsWithDetails}
          walletBalance={wallet?.balance || 0}
          totalDisbursed={wallet?.total_loans_disbursed || 0}
          totalRepaid={wallet?.total_repayments_received || 0}
          organizationId={orgId}
          staffName={session.fullName}
          staffRole={session.role}
        />
      </main>
    </div>
  )
}
