import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { LoanOfficerDashboard } from "@/components/staff/loan-officer-dashboard"

export default async function LoansPage() {
  const authClient = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id, full_name, email")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!orgAdmin) redirect("/auth/login")

  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .single()

  if (!organization) redirect("/auth/login")

  // Get cooperative wallet
  const { data: coopWallet } = await adminClient
    .from("cooperative_wallets")
    .select("*")
    .eq("organization_id", organization.id)
    .single()

  // Fetch loans with member details
  const { data: loanApplications } = await adminClient
    .from("loans")
    .select(`
      *,
      members(
        id,
        full_name, 
        member_id, 
        email, 
        phone,
        bank_account_name,
        bank_account_number,
        bank_code,
        first_name,
        last_name,
        virtual_account_number,
        virtual_account_bank,
        virtual_account_name
      ),
      loan_types(name, code, interest_rate)
    `)
    .eq("organization_id", organization.id)
    .order("application_date", { ascending: false })

  // Fetch loan types
  const { data: loanTypes } = await adminClient
    .from("loan_types")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("status", "active")

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Loans Management</h1>
          <p className="text-muted-foreground">Process loan applications, disbursements, and repayments</p>
        </div>

        <LoanOfficerDashboard
          loanApplications={loanApplications || []}
          loanTypes={loanTypes || []}
          organizationId={organization.id}
          organizationSlug={organization.slug}
          staffId={orgAdmin.organization_id}
          staffName={orgAdmin.full_name || "Admin"}
          cooperativeWallet={coopWallet}
          isAdmin={true}
        />
      </main>
    </div>
  )
}
